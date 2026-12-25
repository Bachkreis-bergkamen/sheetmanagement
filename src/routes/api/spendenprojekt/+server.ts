import { orchestra } from '#lib/server/env.ts';
import { PROJECT_VERSION, publicProject } from '#lib/server/donation-project.ts';
import type { RequestHandler } from './$types';

/** What the orchestra's club is collecting for, for the orchestra's website, without sign-in; `project` is null while there is nothing. */
export const GET: RequestHandler = async () =>
	new Response(JSON.stringify({ version: PROJECT_VERSION, orchestra: orchestra().name, project: await publicProject() }), {
		headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=60' }
	});
