import { error, json } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { MAX_PICTURE_BYTES } from '#lib/server/assistant-pictures.ts';
import { stringsIn } from '#lib/server/app-state.ts';
import { finishSplit, savePrepared, sheetOf } from '#lib/server/part-splits.ts';
import type { RequestHandler } from './$types';

/** `?datei=<file id>`: the tops of a file's pages, as the browser drew them. */
export const GET: RequestHandler = async ({ url }) => {
	const sheet = await sheetOf(url.searchParams.get('datei') ?? '');
	if (!sheet) error(404, t.messages.noFile);
	return new Response(sheet.body as BodyInit, { headers: { 'content-type': sheet.type, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
};

/** A file's sheet of page tops, drawn in the browser. */
export const PUT: RequestHandler = async ({ url, request }) => {
	const [fileId, modified, pages] = ['datei', 'stand', 'seiten'].map((key) => url.searchParams.get(key) ?? '');
	if (Number(request.headers.get('content-length')) > MAX_PICTURE_BYTES) error(413, t.messages.badRequest);
	const bytes = new Uint8Array(await request.arrayBuffer());
	const problem = await savePrepared({ fileId, modified, pages: Number(pages), image: bytes.length ? bytes : null });
	if (problem) error(problem === 'gone' ? 404 : 400, problem === 'gone' ? t.messages.noFile : t.messages.badRequest);
	return json({ ok: true });
};

/** A file was cut into these parts, or stays as it is; `kept`: it was cut, but Drive let nobody take it away. */
export const POST: RequestHandler = async ({ request }) => {
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (typeof body?.pieceId !== 'string' || typeof body.fileId !== 'string') error(400, t.messages.badRequest);
	if (!(await finishSplit(body.pieceId, body.fileId, stringsIn(body.parts).slice(0, 50), body.kept === true))) error(404, t.messages.noPiece);
	return json({ ok: true });
};
