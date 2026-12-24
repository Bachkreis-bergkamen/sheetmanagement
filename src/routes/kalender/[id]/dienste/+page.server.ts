import { addDuty, assignDuty, nudgeHelpers, removeDuty, saveTemplate, unassignDuty, updateDuty, useTemplate } from '#lib/server/duties-page/manage.ts';
import { addRide, leaveDuty, offerDuty, removeRide, takeDuty, takeOverDuty } from '#lib/server/duties-page/own.ts';
import { dutiesView } from '#lib/server/duties-page/view.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * The Dienste of one date (#298): what it needs, who took which place, taking, leaving and
 * handing on one for members and parents (#299), and for organisers setting the jobs up,
 * putting people down, templates and a reminder to those without a job. Below, the date's
 * Fahrgemeinschaften (#196): lifts offered and asked for.
 */
export const load: PageServerLoad = ({ locals, params }) => dutiesView(locals, params.id);

export const actions: Actions = {
	take: ({ locals, params, request }) => takeDuty(locals, params.id, request),
	leave: ({ locals, params, request }) => leaveDuty(locals, params.id, request),
	offer: ({ locals, params, request }) => offerDuty(locals, params.id, request),
	takeOver: ({ locals, params, request }) => takeOverDuty(locals, params.id, request),
	addRide: ({ locals, params, request }) => addRide(locals, params.id, request),
	removeRide: ({ locals, params, request }) => removeRide(locals, params.id, request),
	add: ({ locals, params, request }) => addDuty(locals, params.id, request),
	update: ({ locals, params, request }) => updateDuty(locals, params.id, request),
	remove: ({ locals, params, request }) => removeDuty(locals, params.id, request),
	assign: ({ locals, params, request }) => assignDuty(locals, params.id, request),
	unassign: ({ locals, params, request }) => unassignDuty(locals, params.id, request),
	nudge: ({ locals, params }) => nudgeHelpers(locals, params.id),
	useTemplate: ({ locals, params, request }) => useTemplate(locals, params.id, request),
	saveTemplate: ({ locals, params, request }) => saveTemplate(locals, params.id, request)
};
