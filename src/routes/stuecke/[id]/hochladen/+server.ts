import { error, isHttpError, json } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { GoogleApiError } from '#lib/server/google/client.ts';
import { addPlaceholder, assignFile, beginUpload, binFiles, FolderError, liveBoard, originalScan, suggestNames } from '#lib/server/piece-folder.ts';
import { addToInstrumentation } from '#lib/server/piece-instrumentation.ts';
import type { RequestHandler } from './$types';

/** What went wrong, as the answer the board shows. */
function explain(cause: unknown, what: string): never {
	if (cause instanceof FolderError) error(cause.status, cause.message);
	if (isHttpError(cause)) throw cause;
	// A service account has no storage of its own: new files only go into a shared drive.
	if (cause instanceof GoogleApiError && /storage quota/i.test(cause.message)) error(409, t.pieceFolder.noQuota);
	console.error(`${what} failed:`, cause);
	error(503, t.pieceFolder.failed);
}

/** `?original=<file id>`: a straightened scan as it was before, for the board to put back (#455). */
export const GET: RequestHandler = async ({ params, locals, url }) => {
	const fileId = url.searchParams.get('original');
	if (!fileId) error(400, t.messages.badRequest);
	try {
		const file = await originalScan(locals, params.id, fileId);
		return new Response(file.body, { headers: { 'content-type': 'application/pdf', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
	} catch (cause) {
		explain(cause, 'Reading an original from Drive');
	}
};

/**
 * Uploading parts into a piece folder (#193), in three steps the page takes one after the
 * other: `names` suggests convention names for the dropped files, `start` opens one Drive
 * upload per file (the browser then sends the file to Drive itself), `done` reads the
 * folder again so the new parts show up. The Stimmen board adds: `start` with a `part` (the
 * file gets that part's name), `assign` (a file of the folder onto a row: renamed, swapped or
 * replacing), `start` with `revise` (a straightened scan as a new revision of its file; with `restore` its original again), `bin` (the originals after splitting or merging) and `besetzung` (a voice added).
 * Each step that changes the folder answers with the board as Drive has it now (`board`).
 */
export const POST: RequestHandler = async ({ params, request, locals, url }) => {
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const text = (key: string) => (typeof body?.[key] === 'string' ? (body[key] as string) : undefined);
	try {
		if (body?.step === 'names' && Array.isArray(body.names) && body.names.length <= 60) {
			const names = body.names.filter((name): name is string => typeof name === 'string').map((name) => name.slice(0, 200));
			return json(await suggestNames(locals, params.id, names));
		}
		if (body?.step === 'start' && typeof body.name === 'string' && typeof body.size === 'number') {
			const replace = Array.isArray(body.replace) ? body.replace.filter((id): id is string => typeof id === 'string').slice(0, 20) : undefined;
			return json(await beginUpload(locals, params.id, { name: body.name, size: body.size, part: text('part'), replace, revise: text('revise'), restore: body.restore === true }, url.origin));
		}
		if (body?.step === 'assign' && text('fileId') && text('part')) {
			const then = body.then === 'swap' || body.then === 'replace' ? body.then : undefined;
			const answer = await assignFile(locals, params.id, { fileId: text('fileId')!, part: text('part')!, then, from: text('from') });
			return json(answer.taken ? answer : { ...answer, board: await liveBoard(locals, params.id) });
		}
		if (body?.step === 'bin' && Array.isArray(body.fileIds) && body.fileIds.length <= 20 && body.fileIds.every((id) => typeof id === 'string')) {
			const left = await binFiles(locals, params.id, body.fileIds as string[]);
			return json({ ok: true, ...left, board: await liveBoard(locals, params.id) });
		}
		if (body?.step === 'placeholder' && text('part')) {
			const name = await addPlaceholder(locals, params.id, text('part')!.slice(0, 120));
			return json({ name, board: await liveBoard(locals, params.id) });
		}
		if (body?.step === 'besetzung' && text('voices')) {
			const instrumentation = await addToInstrumentation(locals, params.id, text('voices')!);
			return json({ ok: true, board: await liveBoard(locals, params.id, instrumentation) });
		}
		if (body?.step === 'done') {
			return json({ ok: true, board: await liveBoard(locals, params.id) });
		}
	} catch (cause) {
		explain(cause, 'Uploading to Drive');
	}
	error(400, t.messages.badRequest);
};
