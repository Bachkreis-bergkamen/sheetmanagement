import { buddiesPage, offerBuddy, pairBuddies, unpairBuddies } from '#lib/server/buddies.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => buddiesPage(locals);

export const actions: Actions = {
	offer: ({ locals, request }) => offerBuddy(locals, request),
	pair: ({ locals, request }) => pairBuddies(locals, request),
	end: ({ locals, request }) => unpairBuddies(locals, request)
};
