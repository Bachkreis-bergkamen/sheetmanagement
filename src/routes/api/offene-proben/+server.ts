import { orchestra } from '#lib/server/env.ts';
import { getLibrary, namedItem } from '#lib/server/library.ts';
import { OPEN_REHEARSALS_VERSION, openRehearsals } from '#lib/server/open-rehearsals.ts';
import { getRehearsalPlan } from '#lib/server/repertoire.ts';
import type { RequestHandler } from './$types';

/**
 * Rehearsals anyone may come and try, for the orchestra's website, without sign-in: only what a
 * planner opened on the rehearsal's page, and only of the grown-ups' orchestras. Any site may read it (CORS).
 */
export const GET: RequestHandler = async () => {
	const [library, plan] = await Promise.all([getLibrary(), getRehearsalPlan()]);
	const rehearsals = await openRehearsals(library, (id) => (plan?.byEvent.get(id) ?? []).map((entry) => namedItem(library, entry.pieceName)));
	return new Response(JSON.stringify({ version: OPEN_REHEARSALS_VERSION, orchestra: orchestra().name, rehearsals }), {
		headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=60' }
	});
};
