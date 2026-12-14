import { handleMessage, INVALID_REQUEST, PARSE_ERROR, PROTOCOL_VERSIONS, rpcError, ScopeError } from '#lib/server/mcp/server.ts';
import { CORS, json, notHere, preflight } from '#lib/server/oauth/http.ts';
import { appAccess, readOnly, sharingAppAccess } from '#lib/server/oauth/member.ts';
import { oauthSetup } from '#lib/server/oauth/oauth.ts';
import type { RequestHandler } from './$types';

/**
 * The MCP endpoint (docs/wiki/MCP.md), Streamable HTTP without sessions: POST one JSON-RPC
 * message, get one JSON answer. The bearer token names the member's grant; their rights are
 * read from "Mitglieder" on every request, as for a session.
 */

const MAX_BODY = 64 * 1024;

export const POST: RequestHandler = async ({ request, url, fetch }) => {
	const found = await appAccess(request, url.origin);
	if (!found.ok) {
		if (found.response.status === 404) return notHere();
		// MCP clients read errors as JSON-RPC: this one says to try again.
		if (found.response.status === 503) return json(rpcError(null, INVALID_REQUEST, 'The member list can’t be read just now; try again in a minute.'), 503, { 'retry-after': '60' });
		return found.response;
	}
	const { app } = found;

	const version = request.headers.get('mcp-protocol-version');
	if (version && !(PROTOCOL_VERSIONS as readonly string[]).includes(version)) {
		return json(rpcError(null, INVALID_REQUEST, `Unsupported MCP-Protocol-Version ${version}; this server speaks ${PROTOCOL_VERSIONS.join(', ')}.`), 400);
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

	// The page tools call the app's own pages with this request's token, which SvelteKit's fetch passes on.
	const context = { locals: { auth: 'on' as const, access: app.access }, email: app.email, origin: url.origin, scopes: app.scopes, fetch };
	try {
		const reply = await sharingAppAccess(request, app, () => handleMessage(message, context));
		return reply ? json(reply) : new Response(null, { status: 202, headers: CORS });
	} catch (cause) {
		if (!(cause instanceof ScopeError)) throw cause;
		return readOnly(url.origin);
	}
};

/** No server-sent events: every answer comes with its POST. */
const noStream: RequestHandler = () => (oauthSetup() ? new Response(null, { status: 405, headers: { allow: 'POST, OPTIONS', ...CORS } }) : notHere());
export const GET = noStream;
export const DELETE = noStream;
export const OPTIONS: RequestHandler = preflight;
