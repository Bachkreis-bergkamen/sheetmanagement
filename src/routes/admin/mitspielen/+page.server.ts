import { answerNewcomer, inviteNewcomer, newcomersPage, removeNewcomer } from '#lib/server/newcomers.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => newcomersPage();

export const actions: Actions = {
	answered: ({ request }) => answerNewcomer(request),
	invite: ({ request, url, locals }) => inviteNewcomer(request, url.origin, locals.access.user?.email ?? ''),
	remove: ({ request }) => removeNewcomer(request)
};
