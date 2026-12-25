import { addAssignment, deleteAssignment } from '#lib/server/part-assignments.ts';
import { addMissingPart, createFolder } from '#lib/server/piece-page/folder.ts';
import { manageView } from '#lib/server/piece-page/manage.ts';
import { planScans } from '#lib/server/scan-tasks.ts';
import type { Actions, PageServerLoad } from './$types';

/** A piece's sheet music for organisers; each function checks who may see and change what. */
export const load: PageServerLoad = ({ params, locals, url }) => manageView(locals, params.id, url);

export const actions: Actions = {
	/** Plans scans, as on "Fehlende Stimmen". */
	planScan: ({ locals, request }) => planScans(locals, request),
	createFolder: ({ params, request, locals }) => createFolder(locals, params.id, request),
	placeholder: ({ params, request, locals }) => addMissingPart(locals, params.id, request),
	addAssignment: ({ params, request, locals }) => addAssignment(params.id, request, locals),
	deleteAssignment: ({ request, locals }) => deleteAssignment(request, locals)
};
