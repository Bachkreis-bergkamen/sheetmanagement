import { error } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { commonInstruments, PART_NUMBERS, playableInstruments } from '#lib/music/my-parts.ts';
import type { Part } from '#lib/music/types.ts';
import { getLibrary } from './library.ts';
import { offersOn } from './offers.ts';
import { takesParts } from './piece-folder.ts';

/** The scores a piece has as readable PDFs, the full score before a reduction. */
export const scoresOf = (parts: Part[]) =>
	parts
		.filter((part) => part.kind === 'partitur' && part.mimeType === 'application/pdf' && part.status === 'ok')
		.sort((a, b) => Number(!a.instruments.includes('Partitur')) - Number(!b.instruments.includes('Partitur')));

/**
 * Cutting a missing part out of the score (/stuecke/[id]/aus-partitur). The browser does the
 * work (#lib/music/part-paper.ts); the finished PDF goes the way of every uploaded part
 * (offers.ts), so someone looks at it before it is in the archive.
 */
export async function fromScoreView(id: string, url: URL) {
	const library = await getLibrary();
	const piece = library.piecesById.get(id);
	if (!piece) {
		if (!library.catalog.ok) error(503, t.messages.archiveUnavailable);
		error(404, t.messages.noPiece);
	}
	const instruments = playableInstruments(config);
	const instrument = url.searchParams.get('instrument') ?? '';
	const number = PART_NUMBERS.find((each) => String(each) === url.searchParams.get('nummer'));
	return {
		piece: { id: piece.id, title: piece.title, composer: piece.composer ?? '' },
		scores: scoresOf(piece.detail?.parts ?? []).map((part) => ({ id: part.id, name: part.fileName })),
		instruments,
		common: commonInstruments(config),
		instrument: instruments.includes(instrument) ? instrument : '',
		number: number ? String(number) : '',
		/** Whether the finished part can be handed in here; otherwise it is only downloaded. */
		takesUpload: offersOn() && takesParts(piece)
	};
}
