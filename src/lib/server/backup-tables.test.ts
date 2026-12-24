import { beforeEach, describe, expect, it, vi } from 'vitest';
import { localD1 } from './db/local-d1.ts';
import { SCHEMA } from './db/schema.ts';
import { sqlStore, type D1 } from './db/sql.ts';

/** The tables besides the tabs in the backup (#186), against SQLite through D1's API. */

let db: D1;
let store: ReturnType<typeof sqlStore>;
const fresh = () => {
	db = localD1();
	store = sqlStore(db);
};
vi.mock('./env.ts', async (original) => ({ ...(await original<typeof import('./env.ts')>()), appEnv: () => ({ DB: db }) }));
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./repertoire.ts', () => ({ getRepertoire: vi.fn(async () => ({ ok: false })) }));

const { BACKUP_TABLES, backupTables, NOT_BACKED_UP, readTables } = await import('./backup-tables.ts');
const { allData, restoreFromBackup } = await import('./data-transfer.ts');

beforeEach(fresh);

const run = (sql: string, ...values: unknown[]) => db.prepare(sql).bind(...values).run();
const addPoll = (id: string, title: string) =>
	run(`INSERT INTO polls (id, title, options, groups_json, created_by, created_by_name, created_at) VALUES (?, ?, '["a"]', '[]', 'a@example.org', 'Anna', '2026-12-01')`, id, title);

/** A row in every backed-up table, with a value of the column's type in every column. */
async function fillAll() {
	await store.migrate();
	await readTables(db);
	for (const table of BACKUP_TABLES) {
		const { results } = await db.prepare(`SELECT name, type FROM pragma_table_info('${table}')`).all<{ name: string; type: string }>();
		const value = ({ name, type }: { name: string; type: string }) => (type === 'REAL' ? 2.5 : type === 'INTEGER' ? 1 : `${name} "Ü" 'x'\n{"a":1}`);
		await run(`INSERT INTO ${table} (${results.map(({ name }) => `"${name}"`).join(', ')}) VALUES (${results.map(() => '?').join(', ')})`, ...results.map(value));
	}
}

describe('what a backup holds', () => {
	it('has decided about every table there is', () => {
		const files = import.meta.glob<string>(['/migrations/*.sql', '/src/lib/server/**/*.ts', '!/**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
		const made = new Set(Object.values(files).flatMap((text) => [...text.matchAll(/CREATE TABLE IF NOT EXISTS "?([a-z_]+)"?\s*\(/g)].map((match) => match[1])));
		made.delete('d1_migrations');
		const decided = [...BACKUP_TABLES, ...Object.keys(NOT_BACKED_UP), ...Object.values(SCHEMA).map(({ table }) => table)];
		expect([...made].sort()).toEqual([...decided].sort());
	});

	it('brings every table back into a new database as it was', async () => {
		await fillAll();
		const backup = JSON.parse(JSON.stringify({ ...(await allData()), tabs: { pieces: [{ title: 'Elegie' }] } }));
		expect(Object.values(backup.tables).every((rows) => (rows as unknown[]).length === 1)).toBe(true);
		fresh();
		const plan = await restoreFromBackup(backup);
		expect((await allData()).tables).toEqual(backup.tables);
		expect(plan.rows).toBe(1 + BACKUP_TABLES.length);
	});

	it('leaves out what is confidential', async () => {
		await store.migrate();
		await readTables(db);
		await run(`INSERT INTO trip_lists (trip_id, email, kind, data, saved_at, saved_by) VALUES ('t', 'a@example.org', 'notfall', 'geheim', '', '')`);
		await run(`INSERT INTO accounts (email, password_hash, stamp) VALUES ('a@example.org', 'geheim', '')`);
		expect(JSON.stringify(await allData())).not.toContain('geheim');
	});
});

describe('restoring', () => {
	it('replaces what the file holds and leaves the rest alone', async () => {
		await store.migrate();
		await readTables(db);
		await addPoll('p1', 'Sommerkonzert');
		const backup = JSON.parse(JSON.stringify({ ...(await allData()), tabs: { pieces: [] } }));
		await addPoll('p2', 'Später dazugekommen');
		await run(`INSERT INTO trip_lists (trip_id, email, kind, data, saved_at, saved_by) VALUES ('t', 'a@example.org', 'notfall', '{}', '', '')`);
		await restoreFromBackup(backup);
		expect((await readTables(db)).polls.map((row) => row.title)).toEqual(['Sommerkonzert']);
		expect((await db.prepare('SELECT * FROM trip_lists').all()).results).toHaveLength(1);
	});

	it('takes an older file without tables, and touches none then', async () => {
		await store.migrate();
		await readTables(db);
		await addPoll('p1', 'Sommerkonzert');
		await restoreFromBackup({ tabs: { pieces: [{ title: 'Elegie' }] } });
		expect((await readTables(db)).polls).toHaveLength(1);
	});

	it('changes nothing when a row in the file is refused', async () => {
		await store.migrate();
		await readTables(db);
		await addPoll('p1', 'Sommerkonzert');
		await store.importData({ rows: { pieces: [] }, skipped: [] }, ['pieces']);
		await store.appendData('pieces', [{ title: 'Elegie' }]);
		await expect(restoreFromBackup({ tabs: { pieces: [] }, tables: { polls: [{ id: 'p2' }] } })).rejects.toThrow();
		expect((await readTables(db)).polls.map((row) => row.id)).toEqual(['p1']);
		expect((await store.readData(['pieces'])).pieces).toHaveLength(1);
	});

	it('splits a long table into several statements and keeps the order', async () => {
		const data = 'x'.repeat(150_000);
		const rows = Array.from({ length: 9 }, (_, i) => ({ id: `i${i}`, kind: 'Cello', status: 'da', data, created_at: '' }));
		await restoreFromBackup({ tabs: { pieces: [] }, tables: { lending_instruments: rows } });
		expect((await readTables(db)).lending_instruments).toEqual(rows);
	});

	it('takes only tables a backup holds, and only plain values', () => {
		expect(backupTables({ tables: { accounts: [{ email: 'x' }], polls: [{ id: 'p', title: { a: 1 } }, 'nonsense'], tickets: 'x' } })).toEqual({ polls: [{ id: 'p' }] });
	});
});
