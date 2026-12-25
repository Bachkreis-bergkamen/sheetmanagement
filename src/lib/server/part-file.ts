import { error } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { GoogleApiError } from './google/client.ts';
import { downloadFile } from './google/drive.ts';
import { getGoogle } from './services.ts';

/** One PDF of the archive, fetched by the service account. Whoever calls this has checked that the reader may have it. */
export async function partFile(id: string): Promise<Response> {
	const file = await downloadFile(getGoogle().client, id).catch((cause) => {
		// Drive's status and message tell "not shared" (403/404) from "try again" (429/5xx).
		const status = cause instanceof GoogleApiError ? cause.status : 0;
		console.error(`Downloading part ${id} failed (${status || 'no status'}):`, cause instanceof Error ? cause.message : cause);
		error(502, t.messages.driveFailed(String(status || t.messages.noAnswer)));
	});
	return new Response(file.body, {
		headers: {
			'content-type': 'application/pdf',
			// Opened in the browser's own viewer, not saved.
			'content-disposition': 'inline',
			// For one reader: never in a shared cache.
			'cache-control': 'private, max-age=600',
			'x-content-type-options': 'nosniff'
		}
	});
}
