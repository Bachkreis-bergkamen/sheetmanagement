import { redirect } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { getStore } from '#lib/server/db/index.ts';
import type { PageServerLoad } from './$types';

/**
 * A member's own scores, e.g. a concerto they practise beside the orchestra. The files are in
 * the browser (src/lib/practice/own-scores.ts); the server only says whose to show, so a shared
 * device keeps them apart, and whether the time with them counts as practice time.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.access.user;
	if (locals.auth !== 'on' || !user || !locals.access.member) redirect(303, '/stuecke');
	const account = normalizeEmail(user.email);
	return { account, practising: await getStore().practiceOn(account).catch(() => false) };
};
