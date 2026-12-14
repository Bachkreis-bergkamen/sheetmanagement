/**
 * The OAuth token and revocation requests (docs/wiki/MCP.md) are form posts by the standard
 * (application/x-www-form-urlencoded), sent by the MCP client's server or desktop app without
 * the app's Origin. SvelteKit refuses exactly those as cross-site form posts, before any hook
 * runs. These two endpoints read no cookies, so there is nothing to forge: the entry relabels
 * their body, and they read it as a form whatever its type (formBody in oauth/http.ts).
 */

const PATHS = new Set(['/oauth/token', '/oauth/revoke']);
const FORM = /^application\/x-www-form-urlencoded\b/i;

export function relabelOAuthForm(request: Request): Request {
	if (request.method !== 'POST' || !FORM.test(request.headers.get('content-type') ?? '')) return request;
	if (!PATHS.has(new URL(request.url).pathname)) return request;
	const headers = new Headers(request.headers);
	headers.set('content-type', 'application/x-oauth-form');
	return new Request(request, { headers });
}
