import { CORS, formBody, notHere, preflight } from '#lib/server/oauth/http.ts';
import { oauthSetup, revoke } from '#lib/server/oauth/oauth.ts';
import type { RequestHandler } from './$types';

/** Token revocation (RFC 7009; docs/wiki/MCP.md): either token ends its connection. Always 200. */
export const POST: RequestHandler = async ({ request, url }) => {
	const setup = oauthSetup();
	if (!setup) return notHere();
	await revoke(await formBody(request), setup.secret, url.origin);
	return new Response(null, { status: 200, headers: { 'cache-control': 'no-store', ...CORS } });
};
export const OPTIONS: RequestHandler = preflight;
