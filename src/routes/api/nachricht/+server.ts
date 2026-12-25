import { json } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { fromInternet, visitorAddress } from '#lib/server/visitor.ts';
import { sendWebsiteMessage } from '#lib/server/website-message.ts';
import type { RequestHandler } from './$types';

/** A message from a form on the orchestra's website, without sign-in: mailed on (see website-message.ts). */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const body = await request.json().catch(() => null);
	const result = await sendWebsiteMessage(body && typeof body === 'object' ? body : {}, visitorAddress(request, getClientAddress), !fromInternet(request));
	const headers = { 'cache-control': 'no-store' };
	if (!result.ok) return json({ ok: false, problem: result.problem, message: t.websiteMessage.problems[result.problem] }, { status: result.status, headers });
	return json(result, { headers });
};
