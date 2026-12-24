import { json } from '@sveltejs/kit';
import { OUTLINE_MAX, readOutline, saveOutline, websiteTexts } from '#lib/server/website-texts.ts';
import { isEditorPass } from '#lib/server/website-pass.ts';
import type { RequestHandler } from './$types';

/** The texts editors changed for the orchestra's website, without sign-in: they are on it anyway. */
export const GET: RequestHandler = async () =>
	json(await websiteTexts(), { headers: { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=60' } });

/**
 * Cloudflare puts cf-connecting-ip on every request from the internet and a caller can't leave it
 * out, while a request from Worker to Worker (the website's service binding) has none (see also
 * /api/karten).
 */
const fromInternet = (request: Request) => request.headers.has('cf-connecting-ip');

/** The website asks whether the live editor's pass is good. Only from Worker to Worker. */
export const POST: RequestHandler = async ({ request }) => {
	if (fromInternet(request)) return new Response(null, { status: 403 });
	const { pass } = ((await request.json().catch(() => null)) ?? {}) as { pass?: unknown };
	return new Response(null, { status: (await isEditorPass(pass)) ? 204 : 403 });
};

/** The website says which texts it has. Only from Worker to Worker. */
export const PUT: RequestHandler = async ({ request }) => {
	if (fromInternet(request)) return new Response(null, { status: 403 });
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
