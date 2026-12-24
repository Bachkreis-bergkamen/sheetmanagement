import { answerDates, datesToAnswer } from '#lib/server/event-page/answer-many.ts';
import type { Actions, PageServerLoad } from './$types';

/** Every date ahead on one page, answered together (#569). */
export const load: PageServerLoad = ({ locals }) => datesToAnswer(locals);

export const actions: Actions = {
	default: ({ request, locals }) => answerDates(request, locals)
};
