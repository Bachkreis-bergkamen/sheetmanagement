import { fail, redirect } from '@sveltejs/kit';
import { albumKey } from '#lib/album/album.ts';
import * as t from '#lib/i18n/texts.ts';
import { concertKey, ConcertNames } from '#lib/repertoire/concert-ref.ts';
import { parseFuzzyDate } from '#lib/repertoire/dates.ts';
import { findConcertRow } from '#lib/repertoire/sheet.ts';
import { albumStore } from './album.ts';
import type { AlbumStore } from './album-store.ts';
import { concertVersion } from './archive.ts';
import { requireRight } from './auth/index.ts';
import { getLibrary, isPastConcert, type Library, type LibraryConcert } from './library.ts';
import { notSaved } from './not-saved.ts';
import { movePublicConcerts, publishedIds, withdrawConcert } from './public-concerts.ts';
import { getPartAssignments, getPieceNotes } from './repertoire.ts';
import { moveReportScopes } from './report-scope.ts';
import { deleteRows, readTab, refreshAfterWrite, SheetLayoutError, updateRecords, withSheetLock } from './sheet-writes.ts';

/**
 * Deleting a concert of the archive ("archiv.bearbeiten"). Its programme goes, with the notes and
 * part assignments that hold only for it, and it leaves the website. What isn't the concert's own
 * stays: the pieces and their music, a programme other concerts play too ("Programm wie"), and the
 * members' photos, recordings and comments, which become an album of their own.
 */

/**
 * Only what the calendar doesn't have: it would add a concert of its own again. While the
 * calendar can't be read, a concert with an event isn't known to be gone from it.
 */
const deletable = (concert: LibraryConcert, library: Library) => !!concert.sheet && !concert.event && (library.schedule.ok || !concert.sheet.eventId);

async function albumContents(store: AlbumStore, id: string) {
	const album = albumKey('termin', id);
	const [photos, videos, comments] = await Promise.all([store.photos({ album }), store.videos({ album }), store.comments(album)]);
	return photos.length + videos.length + comments.length;
}

/** What goes and what stays, shown before anyone deletes; null when this concert can't be deleted. */
export async function deletePreview(concert: LibraryConcert) {
	const library = await getLibrary();
	if (!deletable(concert, library)) return null;
	const [notes, assignments, published, store] = await Promise.all([getPieceNotes(), getPartAssignments(), publishedIds(), albumStore()]);
	const its = (row: { concert: string }) => !!row.concert && library.concertByName(row.concert)?.id === concert.id;
	return {
		/** Pieces on its own programme; one it takes from another concert stays there. */
		program: concert.sharedFrom ? 0 : concert.program.length,
		/** Concerts that play its programme and keep it. */
		sharedWith: concert.sharedWith.map(({ title }) => title),
		notes: notes.notes.filter(its).length,
		assignments: assignments.assignments.filter(its).length,
		published: published.has(concert.id),
		past: isPastConcert(concert, library.today),
		/** Photos, recordings and comments; null when they can't be counted. */
		album: store ? await albumContents(store, concert.id).catch(() => null) : 0
	};
}
export type DeletePreview = NonNullable<Awaited<ReturnType<typeof deletePreview>>>;

/** The members' photos, recordings and comments go on as an album of their own. */
async function keepAlbum(concert: LibraryConcert, email: string) {
	const store = await albumStore();
	if (!store || !(await albumContents(store, concert.id))) return;
	const own = await store.addOwnAlbum({ title: concert.title, day: concert.dateKey, email });
	await store.moveAlbum(albumKey('termin', concert.id), albumKey('album', own.id));
}

/** Deletes the rows of a tab that name the concert; a tab that isn't there has none. */
async function deleteNaming(tab: 'pieceNotes' | 'partAssignments', means: (text: string) => boolean) {
	try {
		const table = await readTab(tab);
		await deleteRows(tab, table as never, table.rows.filter((row) => means((row.values as Record<string, string>).concert ?? '')).map((row) => row.row));
	} catch (cause) {
		if (!(cause instanceof SheetLayoutError)) throw cause;
	}
}

/**
 * Takes the concert's rows out. Concerts playing its programme keep it: the first of them gets
 * the rows, the others play that one's from now on. In this order every step leaves all of
 * them with their programme, should a later one fail.
 */
async function deleteConcertRows(sheet: NonNullable<LibraryConcert['sheet']>) {
	const [concerts, program] = await Promise.all([readTab('concerts'), readTab('program')]);
	const row = findConcertRow(concerts, sheet)!;
	const all = concerts.rows
		.filter((one) => one.values.title?.trim())
		.map((one) => ({ row: one.row, title: one.values.title, date: parseFuzzyDate(one.values.date ?? ''), values: one.values }));
	const names = new ConcertNames(all);
	const means = (text: string) => names.get(text)?.row === row.row;

	const own = program.rows.filter((item) => means(item.values.concert ?? ''));
	const withRows = new Set(program.rows.map((item) => names.get(item.values.concert ?? '')?.row));
	const heirs = all.filter((one) => one.row !== row.row && means(one.values.sameProgramAs ?? '') && !withRows.has(one.row));
	const [first, ...others] = heirs;
	if (first && own.length) {
		const ref = names.ref(first);
		await updateRecords('concerts', concerts, others.map((one) => ({ row: one.row, values: { sameProgramAs: ref } })));
		await updateRecords('program', program, own.map((item) => ({ row: item.row, values: { concert: ref } })));
		// The guests came with the programme, unless it names its own.
		const partners = first.values.partners || !row.values.partners ? {} : { partners: row.values.partners };
		await updateRecords('concerts', await readTab('concerts'), [{ row: first.row, values: { sameProgramAs: '', ...partners } }]);
	} else {
		// It played another one's programme itself: they play that one's directly.
		const source = names.get(row.values.sameProgramAs ?? '');
		await updateRecords('concerts', concerts, heirs.map((one) => ({ row: one.row, values: { sameProgramAs: source && source.row !== one.row ? names.ref(source) : '' } })));
		await deleteRows('program', program, own.map((item) => item.row));
	}
	await deleteNaming('pieceNotes', means);
	await deleteNaming('partAssignments', means);
	const fresh = await readTab('concerts');
	const last = findConcertRow(fresh, sheet);
	if (last) await deleteRows('concerts', fresh, [last.row]);
}

/**
 * Concerts whose id changes when one is gone, in the order to move them: of several with one name,
 * the first has the id without a date (sheet.ts), so the next one takes it over.
 */
export function movedIds(before: LibraryConcert[], after: LibraryConcert[]): [from: string, to: string][] {
	const key = (concert: LibraryConcert) => concertKey(concert.sheet!.title, concert.sheet!.date ?? concert.sheet!.dateText);
	const rows = (concerts: LibraryConcert[]) => concerts.filter((concert) => concert.sheet && !concert.sheet.eventId).sort((a, b) => a.sheet!.row - b.sheet!.row);
	const now = new Map(rows(after).map((concert) => [key(concert), concert.id]));
	return rows(before).flatMap((concert): [string, string][] => {
		const id = now.get(key(concert));
		return id && id !== concert.id ? [[concert.id, id]] : [];
	});
}

/** What the app keeps by a concert's id follows the concerts that got another one. */
async function followIds(moves: [string, string][]) {
	if (!moves.length) return;
	await movePublicConcerts(moves);
	await moveReportScopes(moves);
	const store = await albumStore();
	for (const [from, to] of moves) await store?.moveAlbum(albumKey('termin', from), albumKey('termin', to));
}

/** Deletes the concert the page shows, as it was shown: a row changed meanwhile is refused. */
export async function deleteArchiveConcert(locals: App.Locals, id: string, data: FormData) {
	requireRight(locals, 'archiv.bearbeiten');
	const library = await getLibrary();
	const concert = library.concertsById.get(id);
	const sheet = concert?.sheet;
	if (!concert || !sheet) return fail(409, { deleteError: t.editor.notInSheet });
	if (!deletable(concert, library)) return fail(409, { deleteError: t.archive.remove.inCalendar });

	try {
		const conflict = await withSheetLock(async () => {
			const row = findConcertRow(await readTab('concerts'), sheet);
			if (!row || concertVersion(row) !== String(data.get('version'))) return true;
			// First what must not end up with another concert, should the rest fail.
			await keepAlbum(concert, locals.access.user?.email ?? '');
			await withdrawConcert(concert.id);
			await moveReportScopes([[concert.id, null]]);
			await deleteConcertRows(sheet);
			await refreshAfterWrite();
			// The concert is gone either way.
			await followIds(movedIds(library.concerts.filter((other) => other.id !== id), (await getLibrary()).concerts)).catch((cause) =>
				console.error('Following the ids after deleting a concert failed:', cause)
			);
			return false;
		});
		if (conflict) return fail(409, { deleteError: t.common.sheetChanged });
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { deleteError: cause.message });
		const { status, message } = notSaved('Deleting an archive concert', cause, t.archive.remove.failed);
		return fail(status, { deleteError: message });
	}
	redirect(303, '/kalender?geloescht');
}
