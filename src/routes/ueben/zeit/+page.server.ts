import { redirect } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { deletePartNotes, deletePracticeTime, savePractice } from '#lib/server/profile-page/choices.ts';
import { practice } from '#lib/server/profile-page/view.ts';
import type { Actions, PageServerLoad } from './$types';

/** The member's own practice time, its tree and their notes in the parts; on /profil until #625. */
export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.access.user;
	if (locals.auth === 'off' || !user || !locals.access.member) redirect(303, '/meine-noten');
	return { practice: await practice(normalizeEmail(user.email)) };
};

export const actions: Actions = {
	practice: ({ locals, request }) => savePractice(locals, request),
	practiceDelete: ({ locals }) => deletePracticeTime(locals),
	marksDelete: ({ locals }) => deletePartNotes(locals)
};
