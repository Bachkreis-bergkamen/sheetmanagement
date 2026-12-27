import { fillCells, undoStep } from '#lib/server/composer-tidy.ts';
import { reviewPage } from '#lib/server/detail-review.ts';
import type { Actions, PageServerLoad } from './$types';

/** What's missing, one piece at a time, with suggestions to confirm. */
export const load: PageServerLoad = () => reviewPage();

export const actions: Actions = {
	fill: async ({ request }) => fillCells(await request.formData()),
	undo: async ({ request }) => undoStep(await request.formData())
};
