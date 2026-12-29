import { error, json } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { MAX_PICTURE_BYTES } from '#lib/server/assistant-pictures.ts';
import { saveTitlePicture, titlePicture } from '#lib/server/title-pages.ts';
import type { RequestHandler } from './$types';

/** `?stueck=<piece id>`: where its notes print title, composer and arranger, as the browser drew it. */
export const GET: RequestHandler = async ({ url }) => {
	const picture = await titlePicture(url.searchParams.get('stueck') ?? '');
	if (!picture) error(404, t.messages.noFile);
	return new Response(picture.body as BodyInit, { headers: { 'content-type': picture.type, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
};

/** A piece's picture, drawn in the browser. */
export const PUT: RequestHandler = async ({ url, request }) => {
	if (Number(request.headers.get('content-length')) > MAX_PICTURE_BYTES) error(413, t.messages.badRequest);
	const image = new Uint8Array(await request.arrayBuffer());
	const problem = await saveTitlePicture(url.searchParams.get('stueck') ?? '', url.searchParams.get('stand') ?? '', image);
	if (problem) error(problem === 'gone' ? 404 : 400, problem === 'gone' ? t.messages.noFile : t.messages.badRequest);
	return json({ ok: true });
};
