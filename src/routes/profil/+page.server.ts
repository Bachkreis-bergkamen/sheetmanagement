import { profileActions } from '#lib/server/profile-page/actions.ts';
import { profileView } from '#lib/server/profile-page/view.ts';
import type { PageServerLoad } from './$types';

/** The member's own profile: a short list of its areas, each with its current state. */
export const load: PageServerLoad = ({ locals, url, cookies }) => profileView(locals, url, cookies);

export const actions = profileActions;
