import { addAssignment, deleteAssignment } from '#lib/server/part-assignments.ts';
import { reportPart, wishAgain } from '#lib/server/piece-page/feedback.ts';
import { addMissingPart, createFolder } from '#lib/server/piece-page/folder.ts';
import { addNote, deleteNote } from '#lib/server/piece-page/notes.ts';
import { pieceView } from '#lib/server/piece-page/view.ts';
import { planScans } from '#lib/server/scan-tasks.ts';
import type { Actions, PageServerLoad } from './$types';

/** A piece; each function checks who may see and change what. */
export const load: PageServerLoad = ({ params, locals, url }) => pieceView(locals, params.id, url);

export const actions: Actions = {
	/** Plans scans, as on "Fehlende Stimmen". */
	planScan: ({ locals, request }) => planScans(locals, request),
	createFolder: ({ params, request, locals }) => createFolder(locals, params.id, request),
	placeholder: ({ params, request, locals }) => addMissingPart(locals, params.id, request),
	addNote: ({ params, request, locals }) => addNote(locals, params.id, request),
	deleteNote: ({ request, locals }) => deleteNote(locals, request),
	addAssignment: ({ params, request, locals }) => addAssignment(params.id, request, locals),
	deleteAssignment: ({ request, locals }) => deleteAssignment(request, locals),
	again: ({ params, locals }) => wishAgain(locals, params.id),
	report: ({ params, request, locals }) => reportPart(locals, params.id, request)
};
