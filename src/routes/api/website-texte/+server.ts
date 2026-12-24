import { json } from '@sveltejs/kit';
import { OUTLINE_MAX, readOutline, saveOutline, websiteTexts } from '#lib/server/website-texts.ts';
import type { RequestHandler } from './$types';

/** The texts editors changed for the orchestra's website, without sign-in: they are on it anyway. */
export const GET: RequestHandler = async () =>
	json(await websiteTexts(), { headers: { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=60' } });

/**
 * The website says which texts it has. Only through its service binding: Cloudflare puts
 * cf-connecting-ip on every request from the internet and a caller can't leave it out, while a
 * request from Worker to Worker has none (see also /api/karten).
 */
export const PUT: RequestHandler = async ({ request }) => {
	if (request.headers.has('cf-connecting-ip')) return new Response(null, { status: 403 });
	const body = await request.text();
	if (body.length > OUTLINE_MAX) return new Response(null, { status: 413 });
	let value: unknown;
	try {
		value = JSON.parse(body);
	} catch {
		value = null;
	}
	const outline = readOutline(value);
	if (!outline) return new Response(null, { status: 400 });
	await saveOutline(outline);
	return new Response(null, { status: 204 });
};
