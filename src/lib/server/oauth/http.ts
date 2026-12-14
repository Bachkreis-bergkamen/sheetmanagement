/**
 * Answers of the OAuth and MCP endpoints (docs/wiki/MCP.md). They carry no cookies, only bearer
 * tokens and public metadata, so any site may call them: browser-based MCP clients do.
 */

export const CORS = {
	'access-control-allow-origin': '*',
	'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
	'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id, last-event-id',
	'access-control-expose-headers': 'www-authenticate, mcp-session-id',
	'access-control-max-age': '86400'
};

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS, ...headers }
	});
}

/** An OAuth error answer (RFC 6749, 5.2). */
export const oauthError = (status: number, error: string, description: string, headers: Record<string, string> = {}) =>
	json({ error, error_description: description }, status, headers);

/** Sign-in off, or the feature: as if there were nothing here. */
export const notHere = () => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', ...CORS } });

/**
 * The form body of the token and revocation requests. Read as text whatever the type says: the
 * worker entry relabels it (src/worker/oauth-forms.ts), since SvelteKit refuses form posts
 * without the app's own Origin, which a server-side client never sends.
 */
export async function formBody(request: Request): Promise<URLSearchParams> {
	return new URLSearchParams((await request.text()).slice(0, 16_384));
}

/** Requests from one address in a window; the store's rate limit, as for sign-in (#350). */
export const LIMITS = { register: { per: 20, minutes: 60 }, token: { per: 60, minutes: 10 } } as const;
