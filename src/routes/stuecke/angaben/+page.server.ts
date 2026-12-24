import { fail } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { DETAIL_FILTERS, gapCounts, gapsOf, parseGapFilter } from '#lib/repertoire/details.ts';
import { formText, setRecording } from '#lib/server/feedback.ts';
import { getLibrary } from '#lib/server/library.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { SheetLayoutError } from '#lib/server/sheet-writes.ts';
import type { Actions, PageServerLoad } from './$types';


/** Pieces with gaps in their details, to work through on the edit page one after another. */
export const load: PageServerLoad = async ({ url }) => {
	const library = await getLibrary();
	const filter = parseGapFilter(url.searchParams.get('filter')) ?? 'alle';
	const counts = gapCounts(library.pieces);
	return {
		filter,
		filters: DETAIL_FILTERS.map((value) => ({ value, count: counts[value] })),
		total: library.pieces.filter((piece) => piece.sheet).length,
		done: url.searchParams.has('fertig'),
		pieces: library.pieces
			.map((piece) => ({ id: piece.id, title: piece.title, composer: piece.composer, catalogue: piece.catalogue, gaps: gapsOf(piece, filter) }))
			.filter((piece) => piece.gaps.length)
	};
};

export const actions: Actions = {
	/** "Gibt es keins": "keins" in the piece's Hörbeispiel, so the list stops asking for one. */
	noRecording: async ({ request }) => {
		const piece = (await getLibrary()).piecesById.get(formText(await request.formData(), 'id', 200));
		if (!piece?.sheet) return fail(404, { message: t.messages.noPiece });
		try {
			if (!(await setRecording(piece.sheet, t.sheetValues.noRecording))) return fail(404, { message: t.messages.noPiece });
			return { noRecording: piece.title };
		} catch (cause) {
			if (cause instanceof SheetLayoutError) return fail(409, { message: cause.message });
			const { status, message } = notSaved('Marking a piece without a recording', cause, t.messages.sheetFailed);
			return fail(status, { message });
		}
	}
};
