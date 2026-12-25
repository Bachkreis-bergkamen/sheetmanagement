import { json } from '@sveltejs/kit';
import { castVote } from '#lib/server/favourites.ts';
import { fromInternet, visitorAddress } from '#lib/server/visitor.ts';
import type { RequestHandler } from './$types';

/**
 * The audience's favourite piece of the evening (#668), from the website's programme page, without
 * sign-in. Only through the website's service binding, so nobody fills the count from a script.
 */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	if (fromInternet(request)) return new Response(null, { status: 403 });
	const body = await request.json().catch(() => null);
	const result = await castVote(body && typeof body === 'object' ? body : {}, visitorAddress(request, getClientAddress));
	const headers = { 'cache-control': 'no-store' };
	return result.ok ? json(result, { headers }) : json({ ok: false, problem: result.problem }, { status: result.status, headers });
};
