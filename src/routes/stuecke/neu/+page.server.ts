import { addPiece } from '#lib/server/archive.ts';
import { archiveWords } from '#lib/server/archive-words.ts';
import { getLibrary } from '#lib/server/library.ts';
import { driveWriteEnabled } from '#lib/server/services.ts';
import { youtubeEnabled } from '#lib/server/youtube.ts';
import type { Actions, PageServerLoad } from './$types';

/** A new piece: name it, pick the work, check what was found, save it all at once. */
export const load: PageServerLoad = async ({ url }) => {
	const library = await getLibrary();
	const { genres, composers, arrangers } = archiveWords(library);
	return {
		title: url.searchParams.get('titel')?.trim().slice(0, 200) ?? '',
		// The piece's folder in Drive right away, on to the uploads (#193).
		canAddMusic: driveWriteEnabled(),
		/** YouTube can be asked for recordings. */
		recordings: youtubeEnabled(),
		genres,
		composers,
		arrangers,
		/** To say while typing that the piece may be there already. */
		pieces: library.pieces.map(({ id, title, composer }) => ({ id, title, composer }))
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => addPiece(locals, await request.formData())
};
