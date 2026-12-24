import { LAYOUT, type TabKey } from '#lib/repertoire/sheet.ts';
import { backupTables, readTables, restoreStatements, type TableRows } from './backup-tables.ts';
import { forgetDataState } from './data-source.ts';
import { getStore } from './db/index.ts';
import { prepareImport, type SkippedRow } from './db/schema.ts';
import { appEnv } from './env.ts';
import { getRepertoire } from './repertoire.ts';
import { withSheetLock } from './sheet-lock.ts';

/**
 * The orchestra's data as one file (#186): "Alles herunterladen" and the weekly copy in Drive
 * write it, a restore puts it back into D1.
 */

export interface TabPlan {
	key: TabKey;
	tab: string;
	rows: number;
}

export interface ImportPlan {
	tabs: TabPlan[];
	/** The tables besides the tabs: trips, polls, duties and so on. */
	tables: { table: string; rows: number }[];
	/** Rows that go into D1, from tabs and tables. */
	rows: number;
	/** Rows that break a link or check and stay behind, with why. */
	skipped: SkippedRow[];
}

const columnsOf = (key: TabKey) => LAYOUT[key].columns as Record<string, string>;

export class BackupFormatError extends Error {
	constructor() {
		super('Not a backup of this app');
		this.name = 'BackupFormatError';
	}
}

/**
 * The tabs of a backup file ("Alles herunterladen", or the weekly copy in Drive), checked:
 * only tabs and columns the app knows, only text values. Rows are numbered as in a sheet, so
 * the import's hints ("Zeile 7") point at the right entry.
 */
export function backupTabs(backup: unknown): Partial<Record<TabKey, { row: number; cells: Record<string, string> }[]>> {
	const tabs = (backup as { tabs?: unknown } | null)?.tabs;
	if (!tabs || typeof tabs !== 'object' || Array.isArray(tabs)) throw new BackupFormatError();
	const result: Partial<Record<TabKey, { row: number; cells: Record<string, string> }[]>> = {};
	for (const [key, rows] of Object.entries(tabs)) {
		if (!(key in LAYOUT) || !Array.isArray(rows)) continue;
		const known = new Set(Object.keys(columnsOf(key as TabKey)));
		result[key as TabKey] = rows
			.filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !Array.isArray(row))
			.map((row, i) => ({
				row: i + 2,
				cells: Object.fromEntries(
					Object.entries(row).filter((entry): entry is [string, string] => known.has(entry[0]) && typeof entry[1] === 'string' && !!entry[1])
				)
			}))
			// Older backups have the sheet's empty rows with only an unticked checkbox (FALSE) in them.
			.filter(({ cells }) => Object.values(cells).some((value) => value.trim().toUpperCase() !== 'FALSE'));
	}
	if (!Object.keys(result).length) throw new BackupFormatError();
	return result;
}

/**
 * Puts a backup back into D1 (#186): the way back after a mistake older than Time Travel's 30
 * days, or onto a new database. What the file holds is replaced; the rest stays (backup-tables.ts).
 */
export async function restoreFromBackup(backup: unknown): Promise<ImportPlan> {
	const tabs = backupTabs(backup);
	const keys = Object.keys(tabs) as TabKey[];
	const db = database();
	const tables = db ? backupTables(backup) : {};
	// A new database has no tables yet, and the statements below look up their columns.
	if (db) await getStore().migrate();
	const plan = await withSheetLock(async () => {
		const prepared = prepareImport(tabs);
		await getStore().importData(prepared, keys, db && (await restoreStatements(db, tables)));
		forgetDataState();
		const plans = keys.map((key) => ({ key, tab: LAYOUT[key].tab, rows: prepared.rows[key]?.length ?? 0 }));
		const more = Object.entries(tables).map(([table, rows]) => ({ table, rows: rows.length }));
		return { tabs: plans, tables: more, rows: [...plans, ...more].reduce((sum, { rows }) => sum + rows, 0), skipped: prepared.skipped } satisfies ImportPlan;
	});
	await getRepertoire({ force: true });
	return plan;
}

/** D1 itself; the memory store (demo, tests) has only the tabs. */
const database = () => (getStore().kind === 'd1' ? appEnv().DB : undefined);

/** Everything people maintain, by tab and column key, and the other tables by column; for the admins' download and the backup. */
export async function allData(): Promise<{ tabs: Record<string, Record<string, string>[]>; tables: TableRows }> {
	const data = await getStore().readData();
	const db = database();
	return {
		tabs: Object.fromEntries(Object.entries(data).map(([key, rows]) => [key, (rows ?? []).map((row) => row.cells)])),
		tables: db ? await readTables(db) : {}
	};
}
