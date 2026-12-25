import { error, redirect } from '@sveltejs/kit';
import { AREAS, areasOf } from '#lib/profile/areas.ts';
import { profileActions } from '#lib/server/profile-page/actions.ts';
import { profileView } from '#lib/server/profile-page/view.ts';
import type { PageServerLoad } from './$types';

/** One area of the profile; one this account doesn't have (nothing lent any more) leads back to the profile. */
export const load: PageServerLoad = async ({ locals, url, cookies, params }) => {
	const area = AREAS.find((each) => each === params.area);
	if (!area) error(404);
	const view = await profileView(locals, url, cookies);
	if (!areasOf(view).includes(area)) redirect(303, '/profil');
	return { ...view, area };
};

export const actions = profileActions;
