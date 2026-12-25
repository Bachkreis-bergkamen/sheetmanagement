import { error, fail, redirect } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { today } from '#lib/server/members.ts';
import { pollStore, proposalChoices, proposeSectional } from '#lib/server/polls.ts';
import type { Actions, PageServerLoad } from './$types';

/** A member proposes a sectional rehearsal to their own section (#622): it becomes a date poll only they see and answer. */
export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.access.user) error(401, t.messages.signInFirst);
	return { ready: !!pollStore(), choices: await proposalChoices(locals), today: today() };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const result = await proposeSectional(locals, await request.formData());
		if ('error' in result) return fail(result.status, { error: result.error });
		redirect(303, `/termine/${result.id}`);
	}
};
