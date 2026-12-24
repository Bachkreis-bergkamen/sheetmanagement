import { error, fail } from '@sveltejs/kit';
import { newId } from '#lib/feedback/feedback.ts';
import { config } from '#lib/config/index.ts';
import { formText } from '#lib/server/feedback.ts';
import { requireRight } from '#lib/server/auth/index.ts';
import { getPieceNotes } from '#lib/server/repertoire.ts';
import { checkNote, notesOf, sectionOptions } from '#lib/notes/piece-notes.ts';
import { today } from '#lib/server/members.ts';
import { formatDay } from '#lib/events/format.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { appendRecords, deleteRows, ensureTab, readTab, refreshAfterWrite, SheetLayoutError } from '#lib/server/sheet-writes.ts';
import { getLibrary, isPastConcert, type Library, type LibraryPiece } from '#lib/server/library.ts';
import * as t from '#lib/i18n/texts.ts';

/**
 * The piece's notes from rehearsals (#125): current ones, and those for concerts that are
 * over, kept apart so an old cut doesn't confuse the next performance. Who may write them
 * gets the choices for "Für" and "Konzert".
 */
export function notesFor(library: Library, piece: LibraryPiece, notes: Awaited<ReturnType<typeof getPieceNotes>>['notes'], locals: App.Locals) {
	const shown = notesOf(notes, piece.sheet?.title ?? piece.title).map((note) => {
		const concert = note.concert ? library.concertByName(note.concert) : undefined;
		return {
			id: note.id,
			text: note.text,
			section: note.section,
			concert: note.concert ? (concert?.title ?? note.concert) : undefined,
			by: note.by,
			at: /^\d{4}-\d{2}-\d{2}$/.test(note.at) ? formatDay(note.at, config.locale) : note.at,
			earlier: !!concert && isPastConcert(concert, library.today)
		};
	});
	const canWrite = locals.access.rights.has('programme.bearbeiten') && !!piece.sheet;
	return {
		current: shown.filter((note) => !note.earlier),
		earlier: shown.filter((note) => note.earlier),
		form: canWrite ? { ...sectionOptions(config), concerts: noteConcerts(library, piece) } : null
	};
}

/** The concerts a note can be for: coming ones with a row in the sheet, those playing the piece first. */
function noteConcerts(library: Library, piece: LibraryPiece) {
	return library.concerts
		.filter((concert) => concert.sheet && !isPastConcert(concert, library.today))
		.reverse()
		.sort((a, b) => Number(piece.playedAt.includes(b.id)) - Number(piece.playedAt.includes(a.id)))
		.map((concert) => ({ value: concert.sheet!.ref, label: concert.label ? `${concert.title} · ${concert.label.long}` : concert.title }));
}

/** A note from a rehearsal, for a section and a concert or for all. */
export async function addNote(locals: App.Locals, id: string, request: Request) {
	requireRight(locals, 'programme.bearbeiten');
	const library = await getLibrary();
	const piece = library.piecesById.get(id);
	if (!piece?.sheet) error(404, t.messages.noPiece);
	const data = await request.formData();
	const input = { text: formText(data, 'text', 2000), section: formText(data, 'section', 100), concert: formText(data, 'concert', 300) };
	const options = sectionOptions(config);
	const checked = checkNote(input, {
		sections: [...options.sections, ...options.instruments],
		concerts: noteConcerts(library, piece).map((concert) => concert.value)
	});
	if ('problem' in checked) return fail(400, { noteError: t.pieceNotes.problems[checked.problem], noteValues: input });
	try {
		await ensureTab('pieceNotes');
		const table = await readTab('pieceNotes');
		await appendRecords('pieceNotes', table, [
			{
				piece: piece.sheet.title,
				section: checked.values.section,
				concert: checked.values.concert,
				note: checked.values.text,
				by: locals.access.user?.name ?? '',
				at: today(),
				id: newId()
			}
		]);
		await refreshAfterWrite();
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { noteError: t.pieceNotes.notSetUp, noteValues: input });
		const { status, message } = notSaved('Saving a note on a piece', cause, t.pieceNotes.failed);
		return fail(status, { noteError: message, noteValues: input });
	}
	return { noteSaved: true };
}

/** Takes a note away again. */
export async function deleteNote(locals: App.Locals, request: Request) {
	requireRight(locals, 'programme.bearbeiten');
	const id = formText(await request.formData(), 'id', 40);
	try {
		const table = await readTab('pieceNotes');
		const row = id ? table.rows.find((r) => r.values.id === id) : undefined;
		if (!row) return fail(409, { noteError: t.pieceNotes.gone });
		await deleteRows('pieceNotes', table, [row.row]);
		await refreshAfterWrite();
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { noteError: t.pieceNotes.notSetUp });
		const { status, message } = notSaved('Deleting a note on a piece', cause, t.pieceNotes.failed);
		return fail(status, { noteError: message });
	}
	return { noteDeleted: true };
}
