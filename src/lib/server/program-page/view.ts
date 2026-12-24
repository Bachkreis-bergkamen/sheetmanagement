import { error } from '@sveltejs/kit';
import { programVersion } from '#lib/repertoire/program-edit.ts';
import { pickablePieces } from '#lib/server/archive.ts';
import { isOn } from '#lib/server/env.ts';
import { getLibrary, type Library, type LibraryConcert } from '#lib/server/library.ts';
import { leadFirst } from '#lib/repertoire/orchestras.ts';
import { formatDuration } from '#lib/repertoire/duration.ts';
import { getFeedback, getRepertoire } from '#lib/server/repertoire.ts';
import { programSuggestions } from '#lib/repertoire/suggestions.ts';
import { programConcert } from '#lib/repertoire/sheet.ts';
import * as t from '#lib/i18n/texts.ts';

/**
 * Who plays the concert, to pick per piece (#502): our orchestras, then the guests; none
 * when only one does. Guests only next to orchestras we name.
 */
export function performersOf(concert: LibraryConcert): { short: string; name: string; guest: boolean }[] {
	const guests = concert.orchestras.length ? concert.partners : [];
	const all = [
		...concert.orchestras.map((short) => ({ short, name: short, guest: false })),
		...guests.map((partner) => ({ short: partner.shortName, name: partner.name || partner.shortName, guest: true }))
	];
	return all.length > 1 ? all : [];
}

/** The performers of a row (lead first), in the concert's spelling: a row naming none is all of ours. */
export const performersOfRow = (concert: LibraryConcert, value: string | undefined) =>
	leadFirst(value, concert.orchestras, concert.partners.map((partner) => partner.shortName));

/** The programme editor: the concert’s pieces as entered, who plays them, and what to add. `wanted` is "?orchester=EO, A" from the concert page. */
export async function programView(locals: App.Locals, id: string, wanted: string | null) {
	const [library, repertoire, feedback] = await Promise.all([getLibrary(), getRepertoire(), getFeedback()]);
	const concert = library.concertsById.get(id);
	if (!concert) error(404, t.messages.noConcert);
	if (!concert.sheet || !repertoire.ok) {
		return { state: 'not-in-sheet' as const, concert: { id: concert.id, title: concert.title } };
	}

	const sheet = concert.sheet;
	const performers = performersOf(concert);
	return {
		state: 'ready' as const,
		concert: { id: concert.id, title: concert.title },
		// One list for the whole concert (#502); with several performers each piece names its lead and who plays along.
		performers,
		// Pieces added go to the orchestras asked for, else to all of ours.
		defaultOrchestra: performers.length ? (performersOfRow(concert, wanted ?? undefined) ?? '') : '',
		// Guests play: pieces not in our archive can be typed in with what the GEMA list needs.
		guests: performers.some((performer) => performer.guest),
		version: programVersion(repertoire.repertoire.tables.program, programConcert(repertoire.repertoire, sheet)),
		// Sheet entries and library items are sorted alike, so they line up one by one.
		entries: sheet.program.map((entry, i) => ({ entry, item: concert.program[i] })).map(({ entry, item }) => ({
			piece: entry.pieceName,
			notes: entry.notes ?? '',
			orchestra: performers.length ? (performersOfRow(concert, entry.orchestra) ?? '') : '',
			title: item?.title ?? entry.pieceName,
			subtitle: item?.subtitle,
			duration: item?.duration,
			// Sent back as they are, so saving keeps a guest piece's details.
			...(entry.composer ? { composer: entry.composer } : {}),
			...(entry.arranger ? { arranger: entry.arranger } : {}),
			...(entry.publisher ? { publisher: entry.publisher } : {}),
			...(entry.duration ? { durationText: formatDuration(entry.duration) } : {})
		})),
		suggestions: suggestions(library, concert.id, sheet.ref, isOn('wishes') ? (feedback?.wishes ?? []) : []),
		sharedFrom: concert.sharedFrom,
		sharedWith: concert.sharedWith,
		shareOptions: shareOptions(library, concert.id),
		// Only pieces with a row in "Stücke" can be picked; that's what the sheet's dropdown allows too.
		pieces: pickablePieces(library),
		// Pieces not in the archive yet can be added from here (#192).
		canAddPieces: locals.access.rights.has('archiv.bearbeiten')
	};
}

/**
 * Concerts whose programme this one could take over (#70): those in the sheet with a
 * programme of their own, the ones closest in time first.
 */
function shareOptions(library: Library, concertId: string) {
	const concert = library.concertsById.get(concertId);
	// "1957" and "1957-12" count as the middle of the year or month.
	const day = (key: string) => Date.parse(key.length === 4 ? `${key}-07-01` : key.length === 7 ? `${key}-15` : key) / 86_400_000;
	const distance = (key: string) => (concert?.dateKey && key ? Math.abs(day(concert.dateKey) - day(key)) : Infinity);
	return library.concerts
		.filter((other) => other.id !== concertId && other.sheet?.title && other.program.length && !other.sharedFrom)
		.sort((a, b) => distance(a.dateKey) - distance(b.dateKey))
		.slice(0, 30)
		.map((other) => ({ name: other.sheet!.ref, title: other.title, label: other.label?.long ?? other.dateText ?? '', count: other.program.length }));
}

/** Wishes for this concert or any time, and pieces not played for long, ready to add (#91, #108). */
function suggestions(library: Library, concertId: string, concertTitle: string, wishes: NonNullable<Awaited<ReturnType<typeof getFeedback>>>['wishes']) {
	const concert = library.concertsById.get(concertId);
	const lastPlayed = (ids: string[]) =>
		ids
			.map((id) => library.concertsById.get(id)?.dateKey)
			.filter((key): key is string => !!key && key < library.today)
			.sort()
			.at(-1);
	const result = programSuggestions({
		concertTitle,
		programPieceIds: (concert?.program ?? []).flatMap((item) => item.pieceId ?? []),
		today: library.today,
		pieces: library.pieces.map((piece) => ({
			id: piece.id,
			title: piece.title,
			genre: piece.sheet?.genre,
			lastPlayed: lastPlayed(piece.playedAt),
			pickable: !!piece.sheet?.title
		})),
		wishes: wishes
			.filter((wish) => wish.kind === 'piece')
			.map(({ id, title, pieceId, concert: wishConcert, votes, status }) => ({ id, title, pieceId, concert: wishConcert, votes: votes.length, status }))
	});
	// What the editor needs to add one, plus hints for the planner.
	const shown = (suggestion: (typeof result.wished)[number]) => {
		const piece = suggestion.pieceId ? library.piecesById.get(suggestion.pieceId) : undefined;
		return {
			...suggestion,
			name: piece?.sheet?.title,
			subtitle: piece ? [piece.composer, piece.catalogue].filter(Boolean).join(' · ') || undefined : undefined,
			status: piece?.status,
			duration: piece?.sheet?.duration
		};
	};
	return { wished: result.wished.map(shown), longAgo: result.longAgo.map(shown), genres: result.genres };
}
