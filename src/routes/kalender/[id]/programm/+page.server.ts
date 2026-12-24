import { addPieceFromProgram } from '#lib/server/archive.ts';
import { saveProgram, shareProgram } from '#lib/server/program-page/save.ts';
import { programView } from '#lib/server/program-page/view.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals, url }) => programView(locals, params.id, url.searchParams.get('orchester'));

export const actions: Actions = {
	/** A piece that isn't in the archive yet, created from the search; the editor adds it to the programme. */
	newPiece: async ({ request, locals }) => addPieceFromProgram(locals, await request.formData()),
	save: ({ params, request }) => saveProgram(params.id, request),
	/** Plays another concert's programme from now on; this concert's own rows go. */
	share: ({ params, request }) => shareProgram(params.id, request)
};
