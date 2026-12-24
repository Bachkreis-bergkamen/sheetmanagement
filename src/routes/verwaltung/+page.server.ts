import { redirect } from '@sveltejs/kit';
import { organiserGroups } from '#lib/nav.ts';
import { features } from '#lib/server/env.ts';
import { navGroups } from '#lib/server/nav-groups.ts';
import { organiserDashboard } from '#lib/server/organise.ts';
import { countsByPage, openWork } from '#lib/server/todo.ts';
import { websiteGaps } from '#lib/server/website-gaps.ts';
import type { PageServerLoad } from './$types';

/**
 * The organisers' area (#185): what waits, the next dates and every page of organiser work this
 * person may open. Members have no such pages and land on the start page.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const groups = organiserGroups(navGroups({ auth: locals.auth, rights: locals.access.rights, features: features() }));
	if (!groups.length) redirect(303, '/');
	const [work, dashboard, website] = await Promise.all([openWork(locals).catch(() => null), organiserDashboard(locals), websiteGaps(locals).catch(() => null)]);
	return { counts: countsByPage(work), ...dashboard, website: website ?? [] };
};
