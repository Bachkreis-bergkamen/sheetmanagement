import { reportPart, wishAgain } from '#lib/server/piece-page/feedback.ts';
import { addNote, deleteNote } from '#lib/server/piece-page/notes.ts';
import { pieceView } from '#lib/server/piece-page/view.ts';
import type { Actions, PageServerLoad } from './$types';

/** A piece; each function checks who may see and change what. */
export const load: PageServerLoad = ({ params, locals, url }) => pieceView(locals, params.id, url);

export const actions: Actions = {
	addNote: ({ params, request, locals }) => addNote(locals, params.id, request),
	deleteNote: ({ request, locals }) => deleteNote(locals, request),
	again: ({ params, locals }) => wishAgain(locals, params.id),
	report: ({ params, request, locals }) => reportPart(locals, params.id, request)
};
