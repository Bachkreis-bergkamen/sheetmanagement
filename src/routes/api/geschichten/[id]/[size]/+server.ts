import { error } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { ALBUM_RIGHT } from '#lib/server/album.ts';
import { storyFiles, storyStore } from '#lib/server/stories.ts';
import type { RequestHandler } from './$types';

const SIZES = { klein: 'thumb', gross: 'full' } as const;

/** The picture of a memory (stories.ts): open to anyone once approved, before that only to those who approve it. */
export const GET: RequestHandler = async ({ params, locals }) => {
	const size = SIZES[params.size as keyof typeof SIZES];
	const story = size ? await (await storyStore())?.get(params.id) : null;
	if (!story?.photo || (!story.approvedAt && !locals.access.rights.has(ALBUM_RIGHT))) error(404, t.error.notFound);
	const file = await (await storyFiles())?.get(story.id, size);
	if (!file) error(404, t.error.notFound);
	return new Response(file.body as BodyInit, {
		headers: {
			'content-type': file.type,
			// One taken off the website is gone from shared caches within the hour.
			'cache-control': story.approvedAt ? 'public, max-age=3600' : 'private, no-store',
			'content-security-policy': "default-src 'none'; sandbox",
			'x-content-type-options': 'nosniff',
			'cross-origin-resource-policy': story.approvedAt ? 'cross-origin' : 'same-origin',
			...(story.approvedAt ? { 'access-control-allow-origin': '*' } : {})
		}
	});
};
