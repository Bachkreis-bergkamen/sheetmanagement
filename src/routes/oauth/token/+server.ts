import { getStore } from '#lib/server/db/index.ts';
import { LIMITS, formBody, json, notHere, oauthError, preflight } from '#lib/server/oauth/http.ts';
import { exchange, oauthSetup } from '#lib/server/oauth/oauth.ts';
import type { RequestHandler } from './$types';

/** The token endpoint (docs/wiki/MCP.md): a code with its PKCE verifier, or a refresh token, for tokens. */
export const POST: RequestHandler = async ({ request, url, getClientAddress }) => {
	const setup = oauthSetup();
	if (!setup) return notHere();
	if ((await getStore().hit(`oauth-token:${getClientAddress()}`, LIMITS.token.minutes)) > LIMITS.token.per) {
		return oauthError(429, 'slow_down', 'Too many token requests from this address; try again later.', { 'retry-after': '600' });
	}
	const result = await exchange(await formBody(request), setup.secret, url.origin);
	return result.ok ? json(result.body) : oauthError(result.status, result.error, result.description);
};
export const OPTIONS: RequestHandler = preflight;
