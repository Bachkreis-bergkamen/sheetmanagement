import { pieceArt } from '#lib/music/piece-art.ts';
import { bandFor, filmArt, filmSourceUrl, musicalArt } from '#lib/server/film-art.ts';
import { portraitFor, portraitPageUrl } from '#lib/server/portraits.ts';
import { manyComposers } from '#lib/repertoire/contents.ts';
import type { LibraryPiece } from '#lib/server/library.ts';
import { within } from '#lib/server/within.ts';

/** How long the page waits for the picture: enough for one that is cached, not for a lookup elsewhere (#634). */
const WAIT_MS = 60;

/** The banner over the piece's page: a drawing at once, and the picture, which may come after the page. */
export async function bannerOf(piece: LibraryPiece) {
	const { value: picture } = await within(pictureOf(piece), WAIT_MS, null);
	return { art: pieceArt({ genre: piece.sheet?.genre, title: piece.title }), picture };
}

/** The picture in the banner and where it comes from; without one, the drawing stays. */
async function pictureOf(piece: LibraryPiece) {
	// The banner's picture: for film music and musicals the film's logo or an icon for it (#312),
	// else the composer's portrait, else their band's logo (#319), else a drawing for the genre or the title.
	const art = pieceArt({ genre: piece.sheet?.genre, title: piece.title });
	const screen = art === 'filmmusik' || art === 'musical';
	const film = screen ? await filmArt(piece.title, art === 'musical') : null;
	// A medley's many composers: no one face stands for it, the drawing does. A piece from a
	// musical without the genre is found by its composers, before their portrait or band.
	const [portrait, band, musical] =
		film || manyComposers(piece.composer)
			? [null, null, null]
			: await Promise.all([portraitFor(piece.composer), bandFor(piece.composer), screen ? null : musicalArt(piece.title, piece.composer)]);
	// A musical's logo stands for the piece; a photo of some theatre where it ran doesn't, once there is a face.
	const stage = portrait && /\.jpe?g$/i.test(musical?.logo ?? '') ? null : musical;
	// A band's own logo before a photo of someone who happens to have its name.
	const logo = film ?? stage ?? (portrait && !(portrait.modern && band) ? null : band);
	return {
		film: logo && {
			// The picture's file in the address too: the browser keeps each answer for a month, so another picture needs another address.
			src: `/api/filmbild?${new URLSearchParams({
				...(film
					? { titel: piece.title, ...(art === 'musical' ? { musical: '' } : {}) }
					: stage
						? { titel: piece.title, komponist: piece.composer ?? '' }
						: { band: band!.query }),
				bild: logo.logo ?? logo.icon ?? ''
			})}`,
			name: logo.name,
			band: !film && !stage,
			musical: art === 'musical' || !!stage,
			kind: logo.logo ? ('logo' as const) : ('icon' as const),
			source: filmSourceUrl(logo)
		},
		portrait: portrait && {
			src: `/api/portraet?komponist=${encodeURIComponent(portrait.query)}`,
			name: portrait.name,
			source: portraitPageUrl(portrait.file),
			author: portrait.author,
			licence: portrait.licence
		}
	};
}
