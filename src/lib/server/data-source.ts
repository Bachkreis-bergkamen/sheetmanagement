import { LAYOUT, type TabKey } from '#lib/repertoire/sheet.ts';
import { getStore, type DataRow, type DataState } from './db/index.ts';

/**
 * The data people maintain lives in D1 (#186), one table per tab, the rows kept by column key.
 * The builders in #lib read tabs as grids with a header row, so gridOf turns stored rows into
 * one and cellsOf turns values back into stored cells.
 */

/** Other instances' changes show up within this long; this instance's own at once. */
const STATE_MAX_AGE_MS = 2000;
let memo: { at: number; state: DataState } | undefined;

export async function dataState({ force = false } = {}): Promise<DataState> {
	if (!force && memo && Date.now() - memo.at < STATE_MAX_AGE_MS) return memo.state;
	try {
		const state = await getStore().dataState();
		memo = { at: Date.now(), state };
		return state;
	} catch (cause) {
		// D1 hiccups: what this instance knew still holds.
		if (memo) return memo.state;
		throw cause;
	}
}

/**
 * The state as read along with the data, so the same request doesn't ask for it again.
 * Versions only count up, so a read that began before a save and ends after it changes nothing.
 */
export function rememberDataState(state: DataState) {
	if (memo && memo.state.version > state.version) return;
	memo = { at: Date.now(), state };
}

/** After a change: the next read asks D1 again instead of the memo. */
export function forgetDataState() {
	memo = undefined;
}

const columnsOf = (key: TabKey) => Object.entries(LAYOUT[key].columns as Record<string, string>);

/** A tab's rows as a grid: the header in this language, then the rows in order. */
export function gridOf(key: TabKey, rows: DataRow[]): string[][] {
	const columns = columnsOf(key);
	return [columns.map(([, name]) => name), ...rows.map((row) => columns.map(([column]) => row.cells[column] ?? ''))];
}

/** A cell as text: a ticked box is "TRUE". */
const text = (value: string | boolean | number | null | undefined) => (value === true ? 'TRUE' : value === false ? 'FALSE' : String(value ?? '').trim());

/** Values by column key as they're stored: text, only known columns, empty ones left out. */
export function cellsOf(key: TabKey, values: Partial<Record<string, string | boolean | number>>, base: Record<string, string> = {}): Record<string, string> {
	const known = new Set(columnsOf(key).map(([column]) => column));
	const cells = { ...base };
	for (const [column, value] of Object.entries(values)) {
		if (!known.has(column)) continue;
		const cell = text(value);
		if (cell) cells[column] = cell;
		else delete cells[column];
	}
	return cells;
}

/** A row of a grid (in gridOf's column order) by column key. */
export function cellsOfRow(key: TabKey, row: (string | boolean)[]): Record<string, string> {
	return cellsOf(key, Object.fromEntries(columnsOf(key).map(([column], i) => [column, row[i] ?? ''])));
}
