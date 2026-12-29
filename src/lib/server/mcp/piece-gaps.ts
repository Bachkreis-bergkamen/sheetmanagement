import { bare } from '#lib/music/text.ts';
import { fullComposer } from '#lib/music/composer-names.ts';
import { youtubeId } from '#lib/links.ts';
import { watchUrl } from '#lib/album/album.ts';
import { formatDuration } from '#lib/repertoire/duration.ts';
import { isMedley } from '#lib/repertoire/contents.ts';
import { joinList, splitList } from '#lib/repertoire/lists.ts';
import { parseRecordings, recordingsText, withLengths } from '#lib/repertoire/recordings.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { archiveWords } from '../archive-words.ts';
import { fillPieces, tidyFilling, type FillField, type Filling } from '../composer-tidy.ts';
import { gapsOf } from '../detail-review.ts';
import { getLibrary, type LibraryPiece } from '../library.ts';
import { findRecordings, videoSeconds, YoutubeSpentError } from '../youtube.ts';

/**
 * Filling the gaps in the pieces' details with an assistant (docs/wiki/MCP.md): what is missing,
 * recordings to choose from, and many pieces filled in one call. Made to be short: a run goes
 * over the whole archive, so pieces are named by their title and only what is known is sent.
 */

/** What an assistant may ask for and fill, in the order it is listed. */
export const GAP_FIELDS = ['composer', 'arranger', 'genre', 'catalogue', 'duration', 'recording', 'subtitle', 'publisher', 'contents'] as const satisfies readonly FillField[];
/** The gaps worth asking about without being told to; many pieces rightly have no arranger or subtitle. */
export const USUAL_GAPS: readonly FillField[] = ['composer', 'genre', 'catalogue', 'duration', 'recording'];

/** The reason a field with a value was skipped. */
export const ALREADY = 'already filled';
export const MAX_FILLED = 50;
export const MAX_SEARCHED = 10;
const MAX_LENGTH: Partial<Record<FillField, number>> = { contents: 4000, recording: 4000 };

function missingIn(piece: LibraryPiece, fields: readonly FillField[]): FillField[] {
	const usual: readonly string[] = gapsOf(piece);
	const { sheet } = piece;
	return fields.filter((field) => {
		if (field === 'arranger' || field === 'publisher' || field === 'subtitle') return !sheet?.[field];
		// Only a medley has songs to list.
		if (field === 'contents') return !sheet?.contents && isMedley(piece.title);
		return usual.includes(field);
	});
}

export const withRow = (pieces: LibraryPiece[]) => pieces.filter((piece) => piece.sheet);

/** The piece an assistant names, by title or id; a message when none or several fit. */
export function pieceNamed(pieces: LibraryPiece[], name: string): LibraryPiece | string {
	const wanted = normalize(name);
	const found = pieces.filter((piece) => piece.id === name);
	if (!found.length) found.push(...pieces.filter((piece) => normalize(piece.title) === wanted));
	if (!found.length) return 'no such piece';
	return found.length > 1 ? `several pieces have this title, use an id: ${found.map(({ id }) => id).join(', ')}` : found[0];
}

/** What an assistant is told of a piece: only what is known, by title; an id only where the title isn't enough. */
export const pieceLine = (piece: LibraryPiece, all: LibraryPiece[]) => ({
	title: piece.title,
	...(typeof pieceNamed(all, piece.title) === 'string' ? { id: piece.id } : {}),
	...(piece.sheet?.subtitle ? { subtitle: piece.sheet.subtitle } : {}),
	...(piece.composer ? { composer: piece.composer } : {}),
	...(piece.sheet?.arranger ? { arranger: piece.sheet.arranger } : {}),
	...(piece.catalogue ? { catalogue: piece.catalogue } : {})
});

export async function listGaps({ fields, limit, offset }: { fields: readonly FillField[]; limit: number; offset: number }) {
	const library = await getLibrary();
	const all = withRow(library.pieces);
	const open = all.flatMap((piece) => {
		const missing = missingIn(piece, fields);
		return missing.length ? [{ piece, missing }] : [];
	});
	const shown = open.slice(offset, offset + limit);
	return {
		open: open.length,
		...(offset + shown.length < open.length ? { nextOffset: offset + shown.length } : {}),
		// Said once: they hold for the whole run.
		...(offset ? {} : { missingCounts: Object.fromEntries(fields.map((field) => [field, open.filter(({ missing }) => missing.includes(field)).length])), genres: archiveWords(library).genres }),
		pieces: shown.map(({ piece, missing }) => ({ ...pieceLine(piece, all), missing: missing.join(',') }))
	};
}

/** Up to three recordings per piece, best first; `spentForToday` once YouTube has no searches left. */
export async function searchRecordings(names: string[]) {
	const pieces = withRow((await getLibrary()).pieces);
	let spent = false;
	const results = await Promise.all(
		names.map(async (name) => {
			const piece = pieceNamed(pieces, name);
			if (typeof piece === 'string') return { piece: name, problem: piece };
			try {
				const found = await findRecordings({ title: piece.title, composer: piece.composer, arranger: piece.sheet?.arranger });
				return {
					piece: name,
					found: found.map(({ id, title, channel, seconds, fits, lengthFits }) => ({ video: id, title, channel, length: formatDuration(seconds), fits, ...(lengthFits ? {} : { otherArrangement: true }) }))
				};
			} catch (cause) {
				if (cause instanceof YoutubeSpentError) spent = true;
				else console.error('Searching YouTube failed:', cause instanceof Error ? cause.message : cause);
				return { piece: name, problem: cause instanceof YoutubeSpentError ? 'no searches left today' : 'YouTube could not be asked, try again' };
			}
		})
	);
	return { ...(spent ? { spentForToday: true } : {}), results };
}

/** A recording as the archive keeps it, its video looked up so that no invented link is saved; or what is wrong. */
async function recordingValue(value: string): Promise<{ value: string } | { problem: string }> {
	const recordings = parseRecordings(/^[\w-]{11}$/.test(value) ? watchUrl(value) : value);
	if (!recordings.length || recordings.some(({ url }) => !youtubeId(url))) return { problem: 'give a YouTube video id or link' };
	const lengths = new Map<string, number>();
	for (const id of new Set(recordings.map(({ url }) => youtubeId(url)!))) {
		try {
			const seconds = await videoSeconds(id);
			if (!seconds) return { problem: `there is no video ${id}` };
			lengths.set(id, seconds);
		} catch {
			return { problem: 'YouTube could not be asked, try again later' };
		}
	}
	return { value: recordingsText(withLengths(recordings, lengths)) };
}

/** One value as the archive writes it, or what is wrong with it. */
async function valueFor(field: FillField, given: string, genres: string[]): Promise<{ value: string } | { problem: string }> {
	if (given.length > (MAX_LENGTH[field] ?? 300)) return { problem: 'too long' };
	if (field === 'recording') return recordingValue(given);
	if (field === 'composer') return { value: joinList(splitList(given).map((name) => fullComposer(name) ?? name)) };
	if (field === 'genre') {
		const known = splitList(given).map((name) => genres.find((genre) => bare(genre) === bare(name)));
		return known.length && known.every((genre) => genre !== undefined) ? { value: joinList(known) } : { problem: 'not one of the archive’s genres' };
	}
	const value = tidyFilling(field, given);
	return value ? { value } : { problem: field === 'duration' ? 'write it as 7:30' : 'empty' };
}

/** Fills many pieces at once, as one step that can be undone; what couldn't be filled comes back with the reason. */
export async function fillGaps(entries: ({ piece: string } & Partial<Record<FillField, string>>)[]) {
	const library = await getLibrary();
	const pieces = withRow(library.pieces);
	const { genres } = archiveWords(library);
	const skipped: { piece: string; field?: FillField; reason: string }[] = [];
	const fillings: (Filling & { piece: string })[] = [];
	for (const entry of entries) {
		const piece = pieceNamed(pieces, entry.piece);
		if (typeof piece === 'string') {
			skipped.push({ piece: entry.piece, reason: piece });
			continue;
		}
		for (const field of GAP_FIELDS) {
			const given = entry[field]?.trim();
			if (!given) continue;
			const checked = await valueFor(field, given, genres);
			if ('problem' in checked) skipped.push({ piece: entry.piece, field, reason: checked.problem });
			else fillings.push({ id: piece.id, field, value: checked.value, piece: entry.piece });
		}
	}
	if (!fillings.length) return { filled: 0, skipped };
	const result = await fillPieces(fillings);
	if (!('step' in result)) return { problem: result.data.message, skipped };
	const left = result.left.map((filling) => ({ piece: (filling as (typeof fillings)[number]).piece, field: filling.field, reason: ALREADY }));
	return { filled: result.filled, undo: result.step, ...(skipped.length || left.length ? { skipped: [...skipped, ...left] } : {}) };
}
