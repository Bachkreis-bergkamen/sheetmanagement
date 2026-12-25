import { error, json } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { audienceRequest } from '#lib/server/audience.ts';
import { fromInternet, visitorAddress } from '#lib/server/visitor.ts';
import type { RequestHandler } from './$types';

/**
 * Emails about concerts (audience.ts): someone signs up, confirms or leaves on the orchestra's
 * website. Only the website may call it, through its service binding: a sign-up sends a mail to
 * whatever address it names.
 */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	if (fromInternet(request)) error(404, t.error.notFound);
	const body = await request.json().catch(() => null);
	const result = await audienceRequest(body && typeof body === 'object' ? body : {}, visitorAddress(request, getClientAddress));
	return json(result.ok ? result : { ok: false, problem: result.problem }, { status: result.ok ? 200 : result.status, headers: { 'cache-control': 'no-store' } });
};
