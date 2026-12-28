import { fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { daysBefore } from '#lib/days.ts';
import { fillIns, renameInContents, renameInList, spellingGroups, spellingsIn } from '#lib/repertoire/composer-tidy.ts';
import { formatDuration, parseDuration } from '#lib/repertoire/duration.ts';
import { tidyContents } from '#lib/repertoire/contents.ts';
import { listItems, splitList, tidyList } from '#lib/repertoire/lists.ts';
import { tidyRecordings } from '#lib/repertoire/recordings.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { readState, recordIn, stringsIn, writeState } from './app-state.ts';
import { getLibrary, type LibraryPiece } from './library.ts';
import { today } from './members.ts';
import { notSaved } from './not-saved.ts';
import { readTab, refreshAfterWrite, SheetLayoutError, updateRecords, withSheetLock } from './sheet-writes.ts';

/** /stuecke/komponisten (#638): what the page shows, each step it saves, and taking a step back. */

const KEY = 'composer-tidy';
export const UNDO_DAYS = 30;
const KEPT_STEPS = 10;

type Tab = 'pieces' | 'program';
interface ChangedCell {
	tab: Tab;
	/** Finds the row again: its folder or title; in a programme the concert, position and piece. */
	row: string;
	column: 'composer' | 'genre' | 'contents' | 'catalogue' | 'recording' | 'duration' | 'arranger' | 'publisher' | 'subtitle';
	before: string;
	after: string;
}
interface Step {
	id: string;
	at: string;
	/** What it did, for the list: the new spellings, or how many cells were filled. */
	kind: 'rename' | 'fill' | 'confirm';
	names: string[];
	cells: ChangedCell[];
}
interface Kept {
	steps: Step[];
	/** Spellings someone said are right as they are. */
	confirmed: string[];
}

const kept = () =>
	readState(KEY, (value): Kept => {
		const { steps, confirmed } = recordIn<unknown>(value);
		return {
			steps: (Array.isArray(steps) ? (steps as Step[]) : []).filter((step) => step.at.slice(0, 10) >= daysBefore(today(), UNDO_DAYS)),
			confirmed: stringsIn(confirmed)
		};
	});

type Values = Partial<Record<string, string>>;
const rowKey = (tab: Tab, values: Values) =>
	tab === 'pieces' ? values.driveFolderId || normalize(values.title ?? '') : JSON.stringify([values.concert, values.position, values.orchestra, values.piece]);

const tidyPiece = (piece: LibraryPiece) => ({
	id: piece.id,
	title: piece.title,
	catalogue: piece.catalogue,
	category: piece.category,
	folderComposer: piece.detail?.composer,
	composer: piece.sheet?.composer,
	contents: piece.sheet?.contents,
	genre: piece.sheet?.genre
});

export async function tidyPage() {
	const [library, state] = await Promise.all([getLibrary(), kept()]);
	const pieces = library.pieces.filter((piece) => piece.sheet).map(tidyPiece);
	const guests = library.concerts.flatMap((concert) => concert.sheet?.program ?? []).map((entry) => ({ title: entry.pieceName, composer: entry.composer }));
	const genres = listItems([...(config.genres ?? []), ...pieces.map((piece) => piece.genre)]);
	return {
		groups: spellingGroups(spellingsIn(pieces, guests), state.confirmed),
		fills: fillIns(pieces, genres),
		genres: genres.sort((a, b) => a.localeCompare(b, config.locale)),
		steps: state.steps.map(({ id, at, kind, names, cells }) => ({ id, at, kind, names, count: cells.length }))
	};
}

/** Runs one change and reads the data again; what can't be saved becomes a message. */
async function saving<T extends object>(work: () => Promise<T | string>) {
	try {
		const result = await withSheetLock(work);
		if (typeof result === 'string') return fail(400, { message: result });
		await refreshAfterWrite();
		return result;
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { message: cause.message });
		const { status, message } = notSaved('Tidying composers', cause, t.messages.sheetFailed);
		return fail(status, { message });
	}
}

/** Writes the cells `pick` returns for each row, and gives back what changed. */
async function writeCells(tab: Tab, pick: (values: Values, key: string) => Partial<Record<ChangedCell['column'], string>>): Promise<ChangedCell[]> {
	const table = await readTab(tab);
	const updates = table.rows.flatMap(({ row, values }) => {
		const cells = pick(values, rowKey(tab, values));
		return Object.keys(cells).length ? [{ row, values: cells, before: values as Values }] : [];
	});
	await updateRecords(tab, table as never, updates.map(({ row, values }) => ({ row, values })) as never);
	return updates.flatMap(({ values, before }) =>
		Object.entries(values).map(([column, after]) => ({ tab, row: rowKey(tab, before), column: column as ChangedCell['column'], before: before[column] ?? '', after }))
	);
}

/** Remembers a step for undoing it, and gives back its id. */
async function keep(step: Pick<Step, 'kind' | 'names' | 'cells'>, confirmed: string[] = []) {
	const state = await kept();
	const done = { id: crypto.randomUUID(), at: new Date().toISOString(), ...step };
	await writeState(KEY, { steps: [done, ...state.steps].slice(0, KEPT_STEPS), confirmed: [...new Set([...state.confirmed, ...confirmed])] } satisfies Kept);
	return done.id;
}

/** What can be filled in many pieces at once, and how each is written in the archive. */
const FILLABLE = {
	composer: tidyList,
	genre: tidyList,
	catalogue: (text: string) => text,
	recording: (text: string) => tidyRecordings(text) ?? '',
	duration: (text: string) => formatDuration(parseDuration(text) ?? 0).replace(/^0:00$/, ''),
	arranger: tidyList,
	publisher: (text: string) => text,
	subtitle: (text: string) => text,
	contents: tidyContents
} satisfies Partial<Record<ChangedCell['column'], (text: string) => string>>;
export type FillField = keyof typeof FILLABLE;
export interface Filling {
	/** The piece's id. */
	id: string;
	field: FillField;
	value: string;
}
/** A value as the archive writes it; empty when it can't be one (a length that isn't, a recording without a link). */
export const tidyFilling = (field: FillField, value: string): string => FILLABLE[field](value.trim());
const isFillable = (field: string): field is FillField => Object.hasOwn(FILLABLE, field);

const texts = (data: FormData, name: string) => data.getAll(name).map((value) => String(value).trim().slice(0, 300));

/** `von` and `nach` in pairs, one per spelling: every piece, medley song and guest's piece with it gets the new one. */
export const renameComposers = (data: FormData) =>
	saving(async () => {
		const from = texts(data, 'von');
		const to = texts(data, 'nach');
		if (!from.length || from.length !== to.length) return t.composerTidy.choose;
		// A composer is one name: a comma would make it two.
		if (to.some((name) => splitList(name).length !== 1)) return t.composerTidy.oneName;
		const names = new Map(from.map((name, i) => [name, to[i]]));
		const composer = (values: Values) => {
			const renamed = renameInList(values.composer ?? '', names);
			return renamed === undefined ? {} : { composer: renamed };
		};
		const pieces = await writeCells('pieces', (values) => {
			const contents = renameInContents(values.contents ?? '', names);
			return { ...composer(values), ...(contents === undefined ? {} : { contents }) };
		});
		let program: ChangedCell[] = [];
		try {
			program = await writeCells('program', composer);
		} finally {
			// Also when the programmes failed: what was saved can still be taken back.
			if (pieces.length || program.length) await keep({ kind: 'rename', names: [...new Set(to)], cells: [...pieces, ...program] });
		}
		const count = pieces.length + program.length;
		return count ? { renamed: count } : t.composerTidy.changed;
	});

/**
 * Fills these cells in one step that can be undone. Only empty cells are filled, so nobody's
 * entry is overwritten; `left` are those that weren't empty or whose piece has no row.
 */
export const fillPieces = (fillings: Filling[]) =>
	saving(async () => {
		const values = fillings.map(({ field, value }) => tidyFilling(field, value));
		if (!values.length || values.some((value) => !value)) return t.composerTidy.choose;
		const { piecesById } = await getLibrary();
		const wanted = new Map<string, Partial<Record<FillField, string>>>();
		const keys = fillings.map(({ id, field }, i) => {
			const sheet = piecesById.get(id)?.sheet;
			if (!sheet) return undefined;
			const key = rowKey('pieces', { driveFolderId: sheet.driveFolderId, title: sheet.title });
			wanted.set(key, { ...wanted.get(key), [field]: values[i] });
			return key;
		});
		const cells = await writeCells('pieces', (row, key) =>
			Object.fromEntries(Object.entries(wanted.get(key) ?? {}).filter(([column]) => !row[column]?.trim()))
		);
		if (!cells.length) return t.composerTidy.changed;
		const left = fillings.filter(({ field }, i) => !cells.some((cell) => cell.row === keys[i] && cell.column === field));
		return { filled: cells.length, step: await keep({ kind: 'fill', names: [], cells }), left };
	});

/** `id`, `feld` and `wert` per cell, from the pages' forms. */
export async function fillCells(data: FormData) {
	const ids = texts(data, 'id');
	const fields = texts(data, 'feld');
	const typed = texts(data, 'wert');
	if (!ids.length || fields.length !== ids.length || typed.length !== ids.length || !fields.every(isFillable)) return fail(400, { message: t.composerTidy.choose });
	const result = await fillPieces(ids.map((id, i) => ({ id, field: fields[i] as FillField, value: typed[i] })));
	return 'step' in result ? { filled: result.filled, step: result.step } : result;
}

/** "Stimmt so": these spellings aren't asked about again. */
export const confirmSpellings = (data: FormData) =>
	saving(async () => {
		const names = texts(data, 'von');
		if (!names.length) return t.composerTidy.choose;
		await keep({ kind: 'confirm', names, cells: [] }, names);
		return { confirmed: names.length };
	});

/** Takes one step back. A cell edited since stays as it is; the answer says how many. */
export const undoStep = (data: FormData) =>
	saving(async () => {
		const state = await kept();
		const step = state.steps.find(({ id }) => id === data.get('schritt'));
		if (!step) return t.composerTidy.noUndo;
		let back = 0;
		for (const tab of ['pieces', 'program'] as const) {
			const cells = step.cells.filter((cell) => cell.tab === tab);
			if (!cells.length) continue;
			const undone = await writeCells(tab, (values, key) =>
				Object.fromEntries(cells.filter((cell) => cell.row === key && (values[cell.column] ?? '') === cell.after).map((cell) => [cell.column, cell.before]))
			);
			back += undone.length;
		}
		await writeState(KEY, {
			steps: state.steps.filter((each) => each !== step),
			confirmed: step.kind === 'confirm' ? state.confirmed.filter((name) => !step.names.includes(name)) : state.confirmed
		} satisfies Kept);
		return { undone: true, left: step.cells.length - back };
	});
