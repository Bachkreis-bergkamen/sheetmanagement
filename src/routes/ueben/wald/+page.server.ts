import { redirect } from '@sveltejs/kit';
import { forestPage, plantTree } from '#lib/server/forest.ts';
import type { Actions, PageServerLoad } from './$types';

/** The orchestra's forest (#665): everyone's practice trees, without names. */
export const load: PageServerLoad = async ({ locals }) => {
	if (locals.auth === 'off' || !locals.access.user || !locals.access.member) redirect(303, '/meine-noten');
	return { page: await forestPage(locals) };
};

export const actions: Actions = { plant: ({ locals, request }) => plantTree(locals, request) };
