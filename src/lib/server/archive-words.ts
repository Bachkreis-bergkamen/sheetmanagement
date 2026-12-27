import { config } from '#lib/config/index.ts';
import { fullComposer } from '#lib/music/composer-names.ts';
import { bare } from '#lib/music/text.ts';
import { listItems } from '#lib/repertoire/lists.ts';
import type { Library, LibraryPiece } from './library.ts';

/**
 * The names and genres the archive uses already, one by one ("Mozart, Haydn" offers both), so
 * typing and suggestions follow the archive's words.
 */
export function archiveWords(library: Pick<Library, 'pieces'>) {
	const used = (pick: (piece: LibraryPiece) => string | undefined) => listItems(library.pieces.map(pick)).sort((a, b) => a.localeCompare(b, config.locale));
	return {
		genres: listItems([...(config.genres ?? []), ...used((piece) => piece.sheet?.genre)]),
		// The full names first (#638); a surname alone is offered as the full name it stands for; "-" is nobody.
		composers: listItems(used((piece) => piece.sheet?.composer).filter((name) => bare(name)).map((name) => fullComposer(name) ?? name)),
		arrangers: used((piece) => piece.sheet?.arranger),
		publishers: used((piece) => piece.sheet?.publisher)
	};
}
