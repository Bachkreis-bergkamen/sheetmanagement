#!/usr/bin/env node
/**
 * Proves that a backup can be restored (#186): puts a weekly copy from Drive (or a file from
 * "Alles herunterladen") into a throwaway database with the app's own restore, reads everything
 * back and compares it with the file.
 *
 *   node scripts/test-restore.mjs <path to daten-….json>
 *   node scripts/test-restore.mjs <folder from scripts/outside-copy.mjs fetch>
 *
 * Of the second backup's folder (#639) it also looks at the scans and photos: that all are there in
 * their full size, and that a few of each really are PDFs and pictures.
 *
 * The database is Cloudflare's D1 running on this machine, in memory: it starts empty and is gone
 * when the script ends. Nothing here connects to the live app, its database or Google, so no login
 * is needed, and nothing from the file leaves this machine. The file holds members' names and addresses, so only counts, table and column names
 * are printed, never a value. Ends with exit code 1 if anything was lost or changed.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const given = process.argv[2] && resolve(process.argv[2]);
const copy = given && existsSync(join(given, 'inhalt.json')) ? given : null;
const path = copy ? join(copy, 'daten.json') : given;
if (!path) {
	console.error('Which file? node scripts/test-restore.mjs <path to daten-….json>');
	process.exit(1);
}

/** What went wrong without its text: a message from JSON.parse or SQLite can quote the file. */
class Problem extends Error {}

let backup;
try {
	backup = JSON.parse(readFileSync(path, 'utf8'));
} catch (cause) {
	console.error(cause instanceof SyntaxError ? 'The file is not valid JSON: damaged or cut off.' : `The file can't be read (${cause.code}).`);
	process.exit(1);
}

process.env.WRANGLER_SEND_METRICS = 'false';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const { getPlatformProxy } = await import('wrangler');
const { createServer } = await import('vite');

// Wrangler wants a config file. A local binding without an account or a real database id, and
// persist: false, so there is nothing it could reach or leave behind.
const folder = mkdtempSync(join(tmpdir(), 'test-restore-'));
const configPath = join(folder, 'wrangler.json');
writeFileSync(
	configPath,
	JSON.stringify({ name: 'test-restore', compatibility_date: '2026-10-01', d1_databases: [{ binding: 'DB', database_name: 'test-restore', database_id: 'test-restore' }] })
);

let platform;
let vite;
let failed = false;
// The app logs with the data at hand; on this machine's screen that would be members' data.
const { log } = console;
for (const level of ['log', 'info', 'warn', 'error', 'debug']) console[level] = () => {};

try {
	platform = await getPlatformProxy({ configPath, persist: false, envFiles: [] });
	// The app gets only the throwaway database: no Google key, no secrets.
	globalThis.__testRestoreEnv = { DB: platform.env.DB };
	vite = await createServer({
		logLevel: 'silent',
		server: { middlewareMode: true, hmr: false, watch: null },
		optimizeDeps: { noDiscovery: true, include: [] },
		plugins: [
			{
				name: 'throwaway-env',
				enforce: 'pre',
				resolveId: (id) => (id === 'cloudflare:workers' ? '\0throwaway-env' : null),
				load: (id) => (id === '\0throwaway-env' ? 'export const env = globalThis.__testRestoreEnv; export const waitUntil = () => {};' : null)
			}
		]
	});
	const { allData, backupTabs, restoreFromBackup } = await vite.ssrLoadModule('/src/lib/server/data-transfer.ts');
	const { BACKUP_TABLES } = await vite.ssrLoadModule('/src/lib/server/backup-tables.ts');
	const { getStore } = await vite.ssrLoadModule('/src/lib/server/db/index.ts');
	const { getRepertoire, getAccessList } = await vite.ssrLoadModule('/src/lib/server/repertoire.ts');

	const store = getStore();
	if (store.kind !== 'd1') throw new Problem('The throwaway database did not start.');
	await store.migrate();
	const empty = await allData();
	if ([...Object.values(empty.tabs), ...Object.values(empty.tables)].some((rows) => rows.length)) throw new Problem('The throwaway database is not empty.');

	const expected = backupTabs(backup);
	const plan = await restoreFromBackup(backup);
	const { tabs: restored, tables: restoredTables } = await allData();

	log(`Backup from ${/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(backup.exportedAt) ? backup.exportedAt : 'an unknown date'}, database schema ${await store.schemaVersion()}\n`);
	log(`${'Table'.padEnd(22)}${'in file'.padStart(8)}${'restored'.padStart(10)}  result`);
	const compare = (name, before, after) => {
		const columns = differingColumns(before, after);
		// Rows left out shift the ones behind them, so columns only mean something at equal length.
		const result = before.length !== after.length ? `${before.length - after.length} ROWS MISSING` : columns.length ? `CHANGED in ${columns.join(', ')}` : 'identical';
		if (result !== 'identical') failed = true;
		log(`${name.padEnd(22)}${String(before.length).padStart(8)}${String(after.length).padStart(10)}  ${result}`);
	};
	for (const { key } of plan.tabs) compare(key, expected[key].map((row) => row.cells), restored[key] ?? []);
	// The raw rows of the file, so whatever the restore left out shows.
	const tables = backup.tables ?? {};
	for (const table of BACKUP_TABLES) if (table in tables) compare(table, tables[table], restoredTables[table]);
	const absent = BACKUP_TABLES.filter((table) => !(table in tables)).length;
	if (absent) log(`  not in this file, from an older version of the app: ${absent} table(s), such as trips and polls`);
	for (const { tab, row, kind, column } of plan.skipped) log(`  left out: ${tab}, entry ${row - 1} (${kind}: ${column})`);
	// What the restore passes over because this version of the app has no place for it.
	const unknown = Object.keys(backup.tabs).filter((key) => !(key in expected)).length + Object.keys(tables).filter((table) => !BACKUP_TABLES.includes(table)).length;
	const cellsIn = (tabs) => Object.values(tabs).flat().reduce((sum, row) => sum + Object.values(row ?? {}).filter((value) => value && value !== 'FALSE').length, 0);
	const passedOver = cellsIn(backup.tabs) - cellsIn(Object.fromEntries(Object.entries(expected).map(([key, rows]) => [key, rows.map((row) => row.cells)])));
	if (unknown || passedOver) {
		failed = true;
		log(`  not known to this version of the app: ${unknown} table(s), ${passedOver} value(s)`);
	}

	if (copy) checkFiles(copy);

	// The restored database has to work, not just hold the rows: read it the way the pages do.
	const [repertoire, access] = [await getRepertoire({ force: true }), await getAccessList()];
	if (!repertoire.ok || !access) throw new Problem("The app can't read the restored database.");
	log(`\nThe app reads from it: ${repertoire.repertoire.pieces.length} pieces, ${repertoire.repertoire.concerts.length} concerts, ${access.members.length} members`);
	log(failed ? '\nNOT everything came back, see above.' : '\nEverything in the file came back unchanged.');
} catch (cause) {
	failed = true;
	log(`\nThe restore failed: ${cause instanceof Problem ? cause.message : (cause?.name ?? 'unknown error')}`);
	if (process.env.DEBUG) log(cause);
	else if (!(cause instanceof Problem)) log('DEBUG=1 shows the whole error, which can contain data from the file.');
} finally {
	await vite?.close();
	await platform?.dispose();
	rmSync(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/** The scans and photos of a second backup: all there in full size, and a few of each kind looked into. */
function checkFiles(folder) {
	const { files } = JSON.parse(readFileSync(join(folder, 'inhalt.json'), 'utf8'));
	const onDisk = (file) => join(folder, ...file.local.split('/'));
	const lost = files.filter((file) => !existsSync(onDisk(file)) || statSync(onDisk(file)).size !== file.bytes);
	const startsWith = (file, ...starts) => {
		const head = readFileSync(onDisk(file)).subarray(0, 1024).toString('latin1');
		return starts.some((start) => head.includes(start));
	};
	const sample = (list) => [...list].sort(() => Math.random() - 0.5).slice(0, 5);
	const whole = files.filter((file) => !lost.includes(file));
	const scans = sample(whole.filter((file) => /^Noten\/.*\.pdf$/i.test(file.path)));
	const photos = sample(whole.filter((file) => file.path.startsWith('Fotos/')));
	// The first bytes of a PDF, and of WebP, JPEG and PNG.
	const wrong = [...scans.filter((file) => !startsWith(file, '%PDF-')), ...photos.filter((file) => !startsWith(file, 'WEBP', '\xff\xd8\xff', '\x89PNG'))];
	log(`\nScans and photos: ${files.length} in the copy, ${lost.length} missing or cut off; looked into ${scans.length} scans and ${photos.length} photos, ${wrong.length} not readable`);
	if (lost.length || wrong.length) failed = true;
}

/** Columns whose values differ between two lists of rows in the same order. */
function differingColumns(before, after) {
	const columns = new Set();
	before.forEach((cells, i) => {
		for (const column of new Set([...Object.keys(cells), ...Object.keys(after[i] ?? {})])) {
			if ((cells[column] ?? '') !== (after[i]?.[column] ?? '')) columns.add(column);
		}
	});
	return [...columns];
}
