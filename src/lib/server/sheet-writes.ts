import { error } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { matchRows } from '#lib/repertoire/row-match.ts';
import { LAYOUT, readTable, type ColumnKey, type Table, type TabKey } from '#lib/repertoire/sheet.ts';
import { getRepertoire } from './repertoire.ts';
import { cellsOf, cellsOfRow, forgetDataState, gridOf } from './data-source.ts';
import { getStore, type DataRow } from './db/index.ts';
import { DataCheckError, DataConflictError, snake } from './db/schema.ts';
import { withSheetLock } from './sheet-lock.ts';

/**
 * Changes the app makes to the orchestra's data in D1 on someone's behalf (programme editor,
 * admin page). Every change starts from a fresh read, never from the cache. Rows are found by
 * content, then saved by id and the revision read, so a row someone else changed meanwhile is
 * refused instead of overwritten.
 *
 * A read-modify-write (e.g. a +1 on a wish) wraps the whole thing in withSheetLock, so
 * nobody else's change lands between the read and the write.
 */

export { withSheetLock };

export class SheetLayoutError extends Error {
	constructor(readonly tab: string, readonly columns: string[] = []) {
		super(columns.length ? t.messages.missingColumns(tab, columns.join(', ')) : t.messages.missingTab(tab));
		this.name = 'SheetLayoutError';
	}
}

type Columns<K extends TabKey> = ColumnKey<K> & string;

/** One tab in D1 with its stored rows, by grid row (row 2 is rows[0]). */
async function readD1Tab<K extends TabKey>(key: K): Promise<{ table: Table<Columns<K>>; rows: DataRow[] }> {
	const rows = (await getStore().readData([key]))[key];
	if (!rows) throw new SheetLayoutError(LAYOUT[key].tab);
	return { table: readTable(gridOf(key, rows), LAYOUT[key].columns as Record<Columns<K>, string>), rows };
}

/** Where `rows` of the caller's read are in D1 now, found by content. */
async function locate<K extends TabKey>(key: K, table: Table<Columns<K>>, rows: number[]) {
	const now = await readD1Tab(key);
	const found = matchRows(table, now.table, rows);
	if (!found) error(409, t.common.sheetChanged);
	return (row: number) => now.rows[found.get(row)! - 2];
}

/** A column's name as people see it, for a key or a stored column. */
function columnName(key: TabKey, column: string): string {
	const names = LAYOUT[key].columns as Record<string, string>;
	const stored = (name: string) => [snake(name), `${snake(name)}_key`, `${snake(name)}_id`];
	return names[column] ?? names[Object.keys(names).find((name) => stored(name).includes(column)) ?? ''] ?? column;
}

/**
 * A change to D1. What the database refuses comes back as a 409 that says why: a name that
 * links to nothing, a second row where there may be one, a value missing, or a row changed
 * since it was read. Afterwards this instance reads the new state at once.
 */
async function write(key: TabKey, change: () => Promise<void>): Promise<void> {
	try {
		await change();
	} catch (cause) {
		if (cause instanceof DataConflictError) error(409, t.common.sheetChanged);
		if (cause instanceof DataCheckError) error(409, t.dataMove.refused[cause.kind](LAYOUT[cause.tab].tab, columnName(cause.tab, cause.column), cause.value));
		throw cause;
	} finally {
		forgetDataState();
	}
}

/** One tab, read now. Throws SheetLayoutError if the tab doesn't exist. */
export async function readTab<K extends TabKey>(key: K): Promise<Table<Columns<K>>> {
	return (await readD1Tab(key)).table;
}

/** Adds a missing tab, for tabs a page fills on its first save. */
export function ensureTab(key: TabKey): Promise<void> {
	return withSheetLock(() => write(key, () => getStore().addDataTab(key)));
}

/** Appends rows. Values for columns the tab lacks would be lost, so that throws. */
export async function appendRecords<K extends TabKey>(
	key: K,
	table: Table<Columns<K>>,
	records: Partial<Record<Columns<K>, string | boolean>>[]
): Promise<void> {
	if (records.length === 0) return;
	const needed = [...new Set(records.flatMap((record) => Object.keys(record).filter((k) => record[k as Columns<K>])))];
	const missing = needed.filter((column) => table.missing.includes(column as Columns<K>));
	if (missing.length) {
		const names = LAYOUT[key].columns as Record<string, string>;
		throw new SheetLayoutError(LAYOUT[key].tab, missing.map((column) => names[column]));
	}
	return write(key, () => getStore().appendData(key, records.map((record) => cellsOf(key, record))));
}

/** Overwrites some cells of one row (a 1-based grid row number from `table`, a fresh readTab). */
export function updateRecord<K extends TabKey>(
	key: K,
	table: Table<Columns<K>>,
	row: number,
	values: Partial<Record<Columns<K>, string | boolean>>
): Promise<void> {
	return updateRecords(key, table, [{ row, values }]);
}

/** Overwrites cells in several rows at once, e.g. a renamed piece in every programme. */
export async function updateRecords<K extends TabKey>(
	key: K,
	table: Table<Columns<K>>,
	updates: { row: number; values: Partial<Record<Columns<K>, string | boolean>> }[]
): Promise<void> {
	if (updates.length === 0) return;
	return write(key, async () => {
		const at = await locate(key, table, updates.map((update) => update.row));
		// Several updates to one row add up.
		const merged = new Map<number, DataRow>();
		for (const { row, values } of updates) {
			const stored = merged.get(at(row).id) ?? at(row);
			merged.set(stored.id, { ...stored, cells: cellsOf(key, values, stored.cells) });
		}
		await getStore().updateData(key, [...merged.values()]);
	});
}

/** Deletes whole rows (1-based grid row numbers from `table`). */
export async function deleteRows<K extends TabKey>(key: K, table: Table<Columns<K>>, rows: number[]): Promise<void> {
	rows = rows.filter((row) => row > 1);
	if (rows.length === 0) return;
	return write(key, async () => {
		const at = await locate(key, table, rows);
		const gone = new Map(rows.map((row) => [at(row).id, at(row)]));
		await getStore().deleteData(key, [...gone.values()]);
	});
}

/** Replaces every row of a generated tab; `rows` are in the layout's column order. */
export async function replaceRows(key: TabKey, rows: (string | boolean)[][]): Promise<void> {
	if (rows.length === 0) return;
	return write(key, () => getStore().replaceData(key, rows.map((row) => cellsOfRow(key, row)).filter((cells) => Object.keys(cells).length)));
}

/** Reads the data again so the next page shows the change. */
export async function refreshAfterWrite(): Promise<void> {
	await getRepertoire({ force: true });
}
