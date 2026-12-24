import { orchestra } from '#lib/server/env.ts';
import { WANTED_VERSION, wantedForWebsite } from '#lib/server/website-wanted.ts';
import type { RequestHandler } from './$types';

/**
 * The instruments the orchestras are looking for, for the orchestra's website, without sign-in:
 * only what someone ticked on the page "Website". Any site may read it (CORS).
 */
export const GET: RequestHandler = async () =>
	new Response(JSON.stringify({ version: WANTED_VERSION, orchestra: orchestra().name, wanted: await wantedForWebsite() }), {
		headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=60' }
	});
