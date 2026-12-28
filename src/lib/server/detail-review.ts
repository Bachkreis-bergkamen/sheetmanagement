import { mayBeOnImslp } from '#lib/music/imslp.ts';
import type { ReviewField } from '#lib/music/review-card.ts';
import { fillIns } from '#lib/repertoire/composer-tidy.ts';
import { gapsOf as detailGaps } from '#lib/repertoire/details.ts';
import { archiveWords } from './archive-words.ts';
import { getLibrary, type LibraryPiece } from './library.ts';
import { youtubeEnabled } from './youtube.ts';

/**
 * "Vorschläge prüfen" (/stuecke/angaben/pruefen): the pieces with gaps the app may be able to
 * fill, with what the archive itself suggests. The page looks up the rest and shows one piece at
 * a time; what someone confirms is saved by composer-tidy.ts, which only fills empty cells.
 */

/** What's missing and worth looking up. A catalogue number only for works that have one, a recording only where YouTube can be asked. */
export function gapsOf(piece: LibraryPiece): ReviewField[] {
	const { sheet } = piece;
	if (!sheet) return [];
	const missing: Record<ReviewField, boolean> = {
		composer: !piece.composer,
		genre: !sheet.genre,
		catalogue: !piece.catalogue && mayBeOnImslp({ composer: piece.composer, genre: sheet.genre, arranger: sheet.arranger }),
		recording: youtubeEnabled() && detailGaps(piece, 'hoerbeispiel').length > 0,
		duration: !sheet.duration
	};
	return (Object.keys(missing) as ReviewField[]).filter((field) => missing[field]);
}

export async function reviewPage() {
	const library = await getLibrary();
	const words = archiveWords(library);
	const pieces = library.pieces.filter((piece) => piece.sheet);
	// All pieces, not only those with gaps: a composer's other works tell the genre.
	const known = fillIns(
		pieces.map(({ id, title, catalogue, category, composer, detail, sheet }) => ({
			id,
			title,
			catalogue,
			category,
			folderComposer: detail?.composer,
			composer,
			contents: sheet?.contents,
			genre: sheet?.genre
		})),
		words.genres
	);
	return {
		genres: words.genres,
		knownComposers: words.composers,
		pieces: pieces.flatMap((piece) => {
			const gaps = gapsOf(piece);
			if (!gaps.length) return [];
			return {
				id: piece.id,
				title: piece.title,
				composer: piece.composer,
				catalogue: piece.catalogue,
				genre: piece.sheet?.genre,
				arranger: piece.sheet?.arranger,
				recording: piece.sheet?.duration ? undefined : piece.sheet?.recording,
				gaps,
				known: known.flatMap(({ id, field, value, source }) => (id === piece.id && value && source ? [{ field, value, source }] : []))
			};
		})
	};
}
