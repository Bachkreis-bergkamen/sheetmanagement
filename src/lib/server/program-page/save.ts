import { fail, redirect } from '@sveltejs/kit';
import { parseEntries, planProgramSave, programVersion, type EditorEntry, type ProgramTable } from '#lib/repertoire/program-edit.ts';
import { getLibrary, type LibraryConcert } from '#lib/server/library.ts';
import { playedBy } from '#lib/repertoire/orchestras.ts';
import { getRepertoire } from '#lib/server/repertoire.ts';
import { planWishes } from '#lib/server/feedback.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { appendRecords, deleteRows, readTab, refreshAfterWrite, SheetLayoutError, updateRecord, withSheetLock } from '#lib/server/sheet-writes.ts';
import { findConcertRow, programConcert, type SheetConcert } from '#lib/repertoire/sheet.ts';
import { splitList } from '#lib/repertoire/lists.ts';
import * as t from '#lib/i18n/texts.ts';
import { currentProgramAvailable, isCurrentConcert, syncCurrentProgram } from '#lib/server/current-program.ts';
import { performersOf, performersOfRow } from './view.ts';

/** Clears "Programm wie" on the concert's row, so its own rows count. */
async function clearShare(concert: SheetConcert) {
	const concerts = await readTab('concerts');
	if (concerts.indexes.sameProgramAs === undefined) return;
	const row = findConcertRow(concerts, concert);
	if (row?.values.sameProgramAs) await updateRecord('concerts', concerts, row.row, { sameProgramAs: '' });
}

/** The sheet as read for the library, for finding a concert's rows by the names they use. */
async function sheetConcert(sheet: SheetConcert) {
	const repertoire = await getRepertoire();
	if (!repertoire.ok) throw new Error('The sheet could not be read.');
	return programConcert(repertoire.repertoire, sheet);
}

/**
 * Our orchestras whose music changes with this save: their pieces, in order, before and after.
 * Pieces played together count for each of their orchestras. Undefined for a concert of one.
 */
function changedOrchestras(concert: LibraryConcert, rows: ProgramTable['rows'], entries: EditorEntry[]): (string | undefined)[] {
	if (concert.orchestras.length < 2) return [undefined];
	const pieces = (list: { piece: string; notes?: string; orchestra?: string }[], orchestra: string) =>
		JSON.stringify(list.filter((row) => playedBy(performersOfRow(concert, row.orchestra), orchestra)).map((row) => [row.piece, row.notes ?? '']));
	// In the order the editor showed them: by lead orchestra, then as numbered.
	const known = [...concert.orchestras, ...concert.partners.map((partner) => partner.shortName)];
	const rank = (value: string | undefined) => {
		const index = known.indexOf(splitList(performersOfRow(concert, value))[0] ?? '');
		return index === -1 ? known.length : index;
	};
	const before = [...rows]
		.sort((a, b) => rank(a.values.orchestra) - rank(b.values.orchestra) || Number(a.values.position) - Number(b.values.position))
		.map(({ values: v }) => ({ piece: v.piece, notes: v.notes, orchestra: v.orchestra }));
	return concert.orchestras.filter((orchestra) => pieces(before, orchestra) !== pieces(entries, orchestra));
}

/**
 * "ok" or "fehler" after syncing these orchestras' Drive folders, empty when it isn't this
 * concert's turn. Pieces played together go into each of their orchestras' folders.
 */
async function syncIfCurrent(id: string, orchestras: (string | undefined)[]): Promise<string> {
	if (!currentProgramAvailable()) return '';
	const library = await getLibrary();
	const concert = library.concertsById.get(id);
	if (!concert) return '';
	let result = '';
	for (const orchestra of orchestras.filter((name) => isCurrentConcert(concert, library, name))) {
		const done = await syncCurrentProgram(concert, library, orchestra).then(
			() => 'ok',
			(cause) => {
				console.error('Syncing the current programme failed:', cause);
				return 'fehler';
			}
		);
		if (result !== 'fehler') result = done;
	}
	return result;
}

/** Saves the programme as the editor shows it, then puts its pieces into the Drive folders of whoever plays next. */
export async function saveProgram(id: string, request: Request) {
	const data = await request.formData();
	const entries = parseEntries(String(data.get('entries') ?? ''));
	if (!entries) return fail(400, { message: t.messages.programUnreadable });

	const library = await getLibrary();
	const concert = library.concertsById.get(id);
	const sheet = concert?.sheet;
	if (!concert || !sheet) return fail(409, { message: t.editor.notInSheet });
	// Each entry names who plays it; with one performer nobody is named, as before.
	const several = performersOf(concert).length > 0;
	const saved = entries.map((entry) => ({ ...entry, orchestra: several ? performersOfRow(concert, entry.orchestra) : undefined }));
	let changed: (string | undefined)[] = [];

	try {
		// Check and write in one turn: two people saving at once would both find the version they
		// saw, and the concert would end up with both programmes.
		const conflict = await withSheetLock(async () => {
			const [table, named] = await Promise.all([readTab('program'), sheetConcert(sheet)]);
			if (programVersion(table, named) !== String(data.get('version'))) return true;
			const plan = planProgramSave(table, named, saved);
			changed = changedOrchestras(concert, plan.remove.map((row) => table.rows.find((other) => other.row === row)!).filter(Boolean), saved);
			// New rows first: if deleting the old ones fails, nothing is lost, only doubled.
			await appendRecords('program', table, plan.append);
			await deleteRows('program', table, plan.remove);
			// A concert that played another one's programme now has its own.
			if (sheet.sameProgramAs) await clearShare(sheet);
			return false;
		});
		if (conflict) return fail(409, { message: t.editor.conflict });
		// Wishes taken into the programme become "geplant"; the programme counts even if this fails.
		const wishIds = String(data.get('wishes') ?? '').split(',').map((wish) => wish.trim()).filter(Boolean).slice(0, 50);
		await planWishes(wishIds).catch((cause) => console.error('Marking wishes as planned failed:', cause));
		await refreshAfterWrite();
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { message: cause.message });
		const { status, message } = notSaved('Saving a programme', cause, t.messages.sheetFailed);
		return fail(status, { message });
	}
	// The orchestra's next concert: its pieces go into "01 | Aktuelles Programm" too (#60).
	// The programme is saved either way; the concert page says how Drive went.
	const drive = await syncIfCurrent(id, changed);
	redirect(303, `/kalender/${encodeURIComponent(id)}?planung=programm&gespeichert${drive ? `&drive=${drive}` : ''}`);
}

/** Plays another concert's programme from now on; this concert's own rows go. */
export async function shareProgram(id: string, request: Request) {
	const data = await request.formData();
	const library = await getLibrary();
	const concert = library.concertsById.get(id);
	const sheet = concert?.sheet;
	if (!concert || !sheet) return fail(409, { message: t.editor.notInSheet });
	const repertoire = await getRepertoire();
	const picked = repertoire.ok ? repertoire.repertoire.concertNames.get(String(data.get('source') ?? '')) : undefined;
	const source = picked && library.concerts.find((other) => other.sheet?.key === picked.key);
	if (!source?.sheet || source.sheet.key === sheet.key || !source.program.length) {
		return fail(400, { message: t.editor.shareUnknown });
	}
	const ref = source.sheet.ref;

	try {
		const problem = await withSheetLock(async () => {
			const [table, concerts, named] = await Promise.all([readTab('program'), readTab('concerts'), sheetConcert(sheet)]);
			// The version the editor showed.
			if (programVersion(table, named) !== String(data.get('version'))) return t.editor.conflict;
			const row = findConcertRow(concerts, sheet);
			if (!row) return t.editor.notInSheet;
			// The column first: if that fails, the old programme is still there.
			await updateRecord('concerts', concerts, row.row, { sameProgramAs: ref });
			await deleteRows('program', table, planProgramSave(table, named, []).remove);
		});
		if (problem) return fail(409, { message: problem });
		await refreshAfterWrite();
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { message: t.editor.shareNeedsSetup });
		const { status, message } = notSaved('Sharing a programme', cause, t.messages.sheetFailed);
		return fail(status, { message });
	}
	redirect(303, `/kalender/${encodeURIComponent(id)}?planung=programm&gespeichert`);
}
