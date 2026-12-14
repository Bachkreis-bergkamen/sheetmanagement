/**
 * The OAuth token and revocation requests (docs/wiki/MCP.md) are form posts by the standard
 * (application/x-www-form-urlencoded), sent by the MCP client's server or desktop app without
 * the app's Origin. SvelteKit refuses exactly those as cross-site form posts, before any hook
 * runs. These two endpoints read no cookies, so there is nothing to forge: the entry relabels
 * their body, and they read it as a form whatever its type (formBody in oauth/http.ts).
 *
 * The REST API (docs/wiki/API.md) meets the same check when a client posts without a content type
 * (`curl -X POST` with no body) or with a form one (`curl -d`). It reads no cookies either, only
 * the bearer token, which a cross-site form can't send: a POST with one is relabelled as JSON, and
 * callTool says so itself when the body isn't.
 */

const PATHS = new Set(['/oauth/token', '/oauth/revoke']);
const FORM = /^application\/x-www-form-urlencoded\b/i;
const API = /^\/api\/v1(\/|$)/;
/** The types a browser posts cross-site without asking first: SvelteKit checks their origin. */
const SIMPLE = /^(application\/x-www-form-urlencoded|multipart\/form-data|text\/plain)\b/i;

export function relabelOAuthForm(request: Request): Request {
	if (request.method !== 'POST') return request;
	const type = request.headers.get('content-type') ?? '';
	const path = new URL(request.url).pathname;
	if (FORM.test(type) && PATHS.has(path)) return relabelled(request, 'application/x-oauth-form');
	if (API.test(path) && /^Bearer\s/i.test(request.headers.get('authorization') ?? '') && (!type.trim() || SIMPLE.test(type))) return relabelled(request, 'application/json');
	return request;
}

function relabelled(request: Request, type: string): Request {
	const headers = new Headers(request.headers);
	headers.set('content-type', type);
	return new Request(request, { headers });
}
