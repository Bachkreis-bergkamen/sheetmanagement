import { LAYOUT, readTable, type TabKey } from '#lib/repertoire/sheet.ts';

/**
 * Test helper: the orchestra's tables (in D1 since #186) in memory, in place of
 * `#lib/server/sheet-writes.ts`. Each tab is a list of rows (column key → value), numbered from 2
 * as the real ones are; a tab not set doesn't exist, and reading it throws SheetLayoutError.
 *
 *   const sheet = fakeSheet();
 *   vi.mock('./sheet-writes.ts', () => sheet.module);
 *   sheet.tabs.wishes = [{ title: 'Egmont', status: 'offen', id: 'w1' }];
 *
 * `missing` leaves columns out of a tab, like an older one without them.
 */
export function fakeSheet() {
	class SheetLayoutError extends Error {}
	const tabs: Partial<Record<TabKey, Record<string, string>[]>> = {};
	const missing: Partial<Record<TabKey, string[]>> = {};

	const table = (key: TabKey) => {
		const rows = tabs[key];
		if (!rows) throw new SheetLayoutError(LAYOUT[key].tab);
		const columns = LAYOUT[key].columns as Record<string, string>;
		// The header leaves out the missing columns; readTable then lists them in `missing`.
		const keys = Object.keys(columns).filter((column) => !missing[key]?.includes(column));
		return readTable([keys.map((column) => columns[column]), ...rows.map((row) => keys.map((column) => row[column] ?? ''))], columns);
	};
	const rowsOf = (key: TabKey) => {
		const rows = tabs[key];
		if (!rows) throw new SheetLayoutError(LAYOUT[key].tab);
		return rows;
	};

	const module = {
		SheetLayoutError,
		readTab: async (key: TabKey) => table(key),
		ensureTab: async (key: TabKey) => void (tabs[key] ??= []),
		appendRecords: async (key: TabKey, _table: unknown, records: Record<string, string>[]) => {
			const known = Object.keys(table(key).indexes);
			rowsOf(key).push(...records.map((record) => Object.fromEntries(Object.entries(record).filter(([column]) => known.includes(column)))));
		},
		updateRecord: async (key: TabKey, _table: unknown, row: number, values: Record<string, string>) => void Object.assign(rowsOf(key)[row - 2], values),
		updateRecords: async (key: TabKey, _table: unknown, updates: { row: number; values: Record<string, string> }[]) => {
			for (const { row, values } of updates) Object.assign(rowsOf(key)[row - 2], values);
		},
		deleteRows: async (key: TabKey, _table: unknown, rows: number[]) => {
			tabs[key] = rowsOf(key).filter((_, index) => !rows.includes(index + 2));
		},
		refreshAfterWrite: async () => {},
		withSheetLock: <T>(run: () => Promise<T>) => run()
	};

	return { tabs, missing, module };
}
