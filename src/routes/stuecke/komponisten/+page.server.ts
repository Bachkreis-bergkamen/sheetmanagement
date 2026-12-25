import { confirmSpellings, fillCells, renameComposers, tidyPage, undoStep, UNDO_DAYS } from '#lib/server/composer-tidy.ts';
import type { Actions, PageServerLoad } from './$types';

/** One spelling per composer, and suggestions for missing composers and genres (#638). */
export const load: PageServerLoad = async () => ({ ...(await tidyPage()), undoDays: UNDO_DAYS });

export const actions: Actions = {
	rename: async ({ request }) => renameComposers(await request.formData()),
	fill: async ({ request }) => fillCells(await request.formData()),
	confirm: async ({ request }) => confirmSpellings(await request.formData()),
	undo: async ({ request }) => undoStep(await request.formData())
};
