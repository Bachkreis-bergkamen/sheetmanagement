import { error, redirect } from '@sveltejs/kit';
import { DEMO_ROLE_COOKIE } from '#lib/server/auth/index.ts';
import { safeReturnPath } from '#lib/server/auth/redirect.ts';
import { resetDemo } from '#lib/server/demo/backend.ts';
import { seedDemoData } from '#lib/server/demo/seed.ts';
import { forgetDataState } from '#lib/server/data-source.ts';
import { seedDemoPractice } from '#lib/server/demo/practice.ts';
import { today } from '#lib/server/members.ts';
import { DEMO_ADMIN, DEMO_MEMBER } from '#lib/server/demo/data.ts';
import { getStore } from '#lib/server/db/index.ts';
import { isDemo } from '#lib/server/env.ts';
import { resetDemoStores } from '#lib/server/feature-store.ts';
import { refreshAfterWrite } from '#lib/server/sheet-writes.ts';
import { reloadCalendar } from '#lib/server/schedule.ts';
import { getArchiveIndex } from '#lib/server/archive-index.ts';
import type { RequestHandler } from './$types';

/** The demo banner's buttons: switch the demo user, or go back to the sample data. Demo mode only. */
export const POST: RequestHandler = async ({ request, cookies, url }) => {
	if (!isDemo()) error(404, 'Not found');
	// Not a form (a stray request): a client's mistake, not the server's.
	const data = await request.formData().catch(() => null);
	if (!data) error(400);
	const role = data.get('rolle');
	if (role === 'mitglied' || role === 'verwaltung' || role === 'eltern') {
		cookies.set(DEMO_ROLE_COOKIE, role, { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:' });
	}
	if (data.has('zuruecksetzen')) {
		resetDemo();
		resetDemoStores();
		// Both demo users are new again: the tour is offered once more, their practice time and
		// notes are the sample ones, and the Übebereich starts from the beginning.
		const store = getStore();
		await seedDemoData(store);
		forgetDataState();
		await Promise.all(
			[DEMO_ADMIN, DEMO_MEMBER].map((user) =>
				Promise.all([store.setTour(user.email, null), store.setPracticeOn(user.email, false), store.deletePractice(user.email), store.deleteMarks(user.email), store.setDrillProgress(user.email, null)])
			)
		);
		// The seating plans, the stand-ins' links and the piles of parts start empty.
		await Promise.all(['bestuhlung:demo-herbstkonzert', 'aushilfen', 'part-splits', 'title-pages'].map((key) => store.setState(key, '{}')));
		// The completeness check starts again too, with no hint dismissed (#93).
		await store.clearPartChecks();
		await seedDemoPractice(store, today());
		await refreshAfterWrite();
		// The Drive and the calendar change too (renamed files and dates, programme shortcuts): read them again from the sample data.
		await Promise.all([getArchiveIndex({ force: true }), reloadCalendar()]);
	}
	const back = safeReturnPath(String(data.get('weiter') ?? '/'));
	// A member may not open editors and admin pages; after switching, they'd only see an error.
	const forAdmins = /\/(programm|probenplan|bearbeiten)$|^\/(admin|einstellungen|setup|status|meldungen|namen|stuecke\/(?:angaben|aufteilen))/;
	redirect(303, role === 'mitglied' && forAdmins.test(back.split('?')[0]) ? '/' : back);
};
