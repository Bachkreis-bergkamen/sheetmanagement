import { fail, redirect } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { answerByLink, pollByLink } from '#lib/server/poll-links.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * Answering a date poll from a personal link, without signing in: the signed link is the proof.
 * Once answered it shows the answer; "?aendern" opens the form again.
 */
export const load: PageServerLoad = async ({ params, url }) => {
	const poll = await pollByLink(params.token);
	return { poll, editing: !!poll?.open && (!poll.answered || url.searchParams.has('aendern')) };
};

export const actions: Actions = {
	default: async ({ params, request, url }) => {
		const result = await answerByLink(params.token, await request.formData());
		if (result === 'saved') redirect(303, url.pathname);
		if (result === 'invalid') return fail(410, { error: t.polls.byLink.invalid });
		if (result === 'closed') return fail(409, { error: t.polls.byLink.over });
		return fail(503, { error: t.polls.failed });
	}
};
