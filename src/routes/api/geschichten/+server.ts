import { error, json } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { orchestra } from '#lib/server/env.ts';
import { publicStories, sendStory } from '#lib/server/stories.ts';
import { fromInternet, visitorAddress } from '#lib/server/visitor.ts';
import type { RequestHandler } from './$types';

/** Changes when a field is removed or changes its meaning; new fields don't count. */
const STORIES_VERSION = 1;

/** The approved memories for the orchestra's website, by year, without sign-in. 404 while the album is off. */
export const GET: RequestHandler = async ({ url }) => {
	const stories = await publicStories();
	if (!stories) error(404, t.error.notFound);
	const image = (id: string, size: 'klein' | 'gross') => `${url.origin}/api/geschichten/${id}/${size}`;
	const body = {
		version: STORIES_VERSION,
		orchestra: orchestra().name,
		stories: stories.map(({ id, year, text, name, photo }) => ({
			id,
			year,
			text,
			...(name ? { name } : {}),
			...(photo ? { photo: { width: photo.width, height: photo.height, thumbnail: image(id, 'klein'), image: image(id, 'gross') } } : {})
		}))
	};
	return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=60' } });
};

/** A new memory, only from the website itself, through its service binding; it waits for approval. */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	if (fromInternet(request)) error(404, t.error.notFound);
	const body = await request.json().catch(() => null);
	const result = await sendStory(body && typeof body === 'object' ? body : {}, visitorAddress(request, getClientAddress));
	return json(result.ok ? result : { ok: false, problem: result.problem }, { status: result.ok ? 200 : result.status, headers: { 'cache-control': 'no-store' } });
};
