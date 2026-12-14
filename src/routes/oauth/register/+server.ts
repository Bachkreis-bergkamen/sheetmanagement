import { getStore } from '#lib/server/db/index.ts';
import { LIMITS, json, notHere, oauthError, preflight } from '#lib/server/oauth/http.ts';
import { oauthSetup, registerClient } from '#lib/server/oauth/oauth.ts';
import type { RequestHandler } from './$types';

/** Dynamic client registration (RFC 7591; docs/wiki/MCP.md): an app gets its client id here. */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const setup = oauthSetup();
	if (!setup) return notHere();
	if ((await getStore().hit(`oauth-register:${getClientAddress()}`, LIMITS.register.minutes)) > LIMITS.register.per) {
		return oauthError(429, 'slow_down', 'Too many registrations from this address; try again later.', { 'retry-after': '3600' });
	}
	let metadata: unknown;
	try {
		metadata = JSON.parse((await request.text()).slice(0, 16_384));
	} catch {
		return oauthError(400, 'invalid_client_metadata', 'The body must be JSON.');
	}
	const result = await registerClient(metadata, setup.secret);
	return result.ok ? json(result.body, 201) : oauthError(400, result.error, result.description);
};
export const OPTIONS: RequestHandler = preflight;
