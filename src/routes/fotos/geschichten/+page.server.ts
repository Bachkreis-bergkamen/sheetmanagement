import { approveStory, removeStory, storiesPage } from '#lib/server/stories.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => storiesPage();

export const actions: Actions = {
	approve: ({ request }) => approveStory(request),
	remove: ({ request }) => removeStory(request)
};
