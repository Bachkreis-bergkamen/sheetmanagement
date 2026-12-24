import { moveUp, removeParticipant, removeTrip, saveEvents, updateTrip } from '#lib/server/trip-page/organise.ts';
import { confirmChild, decline, signUp, withdrawChild } from '#lib/server/trip-page/signup.ts';
import { saveWebsite } from '#lib/server/public-trips.ts';
import { tripView } from '#lib/server/trip-page/view.ts';
import type { Actions, PageServerLoad } from './$types';

/** A trip (#334); each function in #lib/server/trip-page checks who may see and change it. */
export const load: PageServerLoad = ({ locals, params, url }) => tripView(locals, params.id, url.searchParams.has('gespeichert'));

export const actions: Actions = {
	signup: ({ locals, params, request }) => signUp(locals, params.id, request),
	decline: ({ locals, params }) => decline(locals, params.id),
	confirmChild: ({ locals, params, request }) => confirmChild(locals, params.id, request),
	withdrawChild: ({ locals, params, request }) => withdrawChild(locals, params.id, request),
	update: ({ locals, params, request }) => updateTrip(locals, params.id, request),
	events: ({ locals, params, request }) => saveEvents(locals, params.id, request),
	moveUp: ({ locals, params, request }) => moveUp(locals, params.id, request),
	removeParticipant: ({ locals, params, request }) => removeParticipant(locals, params.id, request),
	website: ({ locals, params, request }) => saveWebsite(locals, params.id, request),
	remove: ({ locals, params }) => removeTrip(locals, params.id)
};
