import { accessForEmail } from '#lib/server/auth/index.ts';
import { handleMessage, INVALID_REQUEST, PARSE_ERROR, PROTOCOL_VERSIONS, rpcError, ScopeError } from '#lib/server/mcp/server.ts';
import { CORS, json, notHere, preflight } from '#lib/server/oauth/http.ts';
import { bearer, oauthSetup, readAccess } from '#lib/server/oauth/oauth.ts';
import type { RequestHandler } from './$types';

/**
 * The MCP endpoint (docs/wiki/MCP.md), Streamable HTTP without sessions: POST one JSON-RPC
 * message, get one JSON answer. The bearer token names the member's grant; their rights are
 * read from "Mitglieder" on every request, as for a session.
 */

const MAX_BODY = 64 * 1024;

/** 401 with where to find the authorization server (RFC 9728, 5.1): how a client starts the sign-in. */
function unauthorized(origin: string, tokenGiven: boolean) {
	const metadata = `${origin}/.well-known/oauth-protected-resource/mcp`;
	const challenge = `Bearer resource_metadata="${metadata}"${tokenGiven ? ', error="invalid_token", error_description="The access token is invalid, expired or revoked."' : ''}`;
	return json({ error: 'invalid_token', error_description: 'Sign in through OAuth first.' }, 401, { 'www-authenticate': challenge });
}

export const POST: RequestHandler = async ({ request, url }) => {
	const setup = oauthSetup();
	if (!setup) return notHere();
	const token = bearer(request);
	const found = await readAccess(token, setup.secret, url.origin);
	if (!found) return unauthorized(url.origin, !!token);

	const version = request.headers.get('mcp-protocol-version');
	if (version && !(PROTOCOL_VERSIONS as readonly string[]).includes(version)) {
		return json(rpcError(null, INVALID_REQUEST, `Unsupported MCP-Protocol-Version ${version}; this server speaks ${PROTOCOL_VERSIONS.join(', ')}.`), 400);
	}

	const access = await accessForEmail(found.grant.email, setup.auth);
	if (access.unavailable) return json(rpcError(null, INVALID_REQUEST, 'The member list can’t be read just now; try again in a minute.'), 503, { 'retry-after': '60' });
	// Removed from "Mitglieder", or a parent account (which sees only the parents' area): nothing here.
	if (!access.member || access.parent?.only || !access.rights.has('ansehen')) {
		return json({ error: 'insufficient_scope', error_description: 'This account has no access to the orchestra’s data any more.' }, 403, {
			'www-authenticate': 'Bearer error="insufficient_scope", error_description="No access to the orchestra’s data."'
		});
	}

	const body = await request.text();
	if (body.length > MAX_BODY) return json(rpcError(null, INVALID_REQUEST, 'The request is too large.'), 413);
	let message: unknown;
	try {
		message = JSON.parse(body);
	} catch {
		return json(rpcError(null, PARSE_ERROR, 'The body is not valid JSON.'), 400);
	}
	if (Array.isArray(message)) return json(rpcError(null, INVALID_REQUEST, 'Send one message per request; batches are not supported.'), 400);

	const context = { locals: { auth: 'on' as const, access }, email: found.grant.email, origin: url.origin, scopes: found.scopes };
	try {
		const reply = await handleMessage(message, context);
		return reply ? json(reply) : new Response(null, { status: 202, headers: CORS });
	} catch (cause) {
		if (!(cause instanceof ScopeError)) throw cause;
		const metadata = `${url.origin}/.well-known/oauth-protected-resource/mcp`;
		return json({ error: 'insufficient_scope', error_description: 'This connection may only read. Connect again and leave “write” ticked.' }, 403, {
			'www-authenticate': `Bearer error="insufficient_scope", scope="read write", resource_metadata="${metadata}"`
		});
	}
};

/** No server-sent events: every answer comes with its POST. */
const noStream: RequestHandler = () => (oauthSetup() ? new Response(null, { status: 405, headers: { allow: 'POST, OPTIONS', ...CORS } }) : notHere());
export const GET = noStream;
export const DELETE = noStream;
export const OPTIONS: RequestHandler = preflight;
