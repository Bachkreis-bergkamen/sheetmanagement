import { error } from '@sveltejs/kit';
import type { Catalog } from '#lib/music/catalog.ts';
import { audioParts } from '#lib/music/listen.ts';
import { getCatalog } from '#lib/server/catalog.ts';
import { GoogleApiError } from '#lib/server/google/client.ts';
import { downloadFile } from '#lib/server/google/drive.ts';
import { getGoogle } from '#lib/server/services.ts';
import type { RequestHandler } from './$types';
import * as t from '#lib/i18n/texts.ts';

// The audio files of the archive with their type, per catalog snapshot.
const audioTypes = new WeakMap<Catalog, Map<string, string>>();
function archiveAudio(catalog: Catalog): Map<string, string> {
	let types = audioTypes.get(catalog);
	if (!types) {
		types = new Map(catalog.pieces.flatMap((piece) => audioParts(piece.parts).map((part) => [part.id, part.mimeType] as const)));
		audioTypes.set(catalog, types);
	}
	return types;
}

// What the player needs from Drive's answer to seek: which bytes these are, and of how many.
const PASSED = ['content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag'];

/**
 * An audio file of a piece's folder (an mp3 as its Hörbeispiel), fetched by the service account
 * and streamed to the browser's own player. A Range goes along to Drive, so the player can jump
 * ahead without loading the whole file. Members only, and only audio files of the archive.
 */
export const GET: RequestHandler = async ({ params, locals, request }) => {
	if (locals.auth !== 'on' || !locals.access.member) error(403, t.messages.membersOnly);
	const catalog = await getCatalog();
	if (!catalog.ok) error(503, t.messages.archiveUnavailable);
	const type = archiveAudio(catalog.catalog).get(params.id);
	if (!type) error(404, t.messages.noFile);

	const range = request.headers.get('range') ?? undefined;
	const file = await downloadFile(getGoogle().client, params.id, range).catch((cause) => {
		const status = cause instanceof GoogleApiError ? cause.status : 0;
		// A range past the end: the player asks again from the start.
		if (status === 416) error(416, t.messages.noFile);
		console.error(`Downloading audio ${params.id} failed (${status || 'no status'}):`, cause instanceof Error ? cause.message : cause);
		error(502, t.messages.driveFailed(String(status || t.messages.noAnswer)));
	});
	const headers = new Headers({
		'content-type': type,
		'content-disposition': 'inline',
		// Members only: never in a shared cache.
		'cache-control': 'private, max-age=3600',
		'x-content-type-options': 'nosniff'
	});
	for (const name of PASSED) {
		const value = file.headers.get(name);
		if (value) headers.set(name, value);
	}
	if (!headers.has('accept-ranges')) headers.set('accept-ranges', 'bytes');
	return new Response(file.body, {
		status: file.status === 206 ? 206 : 200,
		headers
	});
};
