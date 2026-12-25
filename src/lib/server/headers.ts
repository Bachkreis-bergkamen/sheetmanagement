/**
 * Security headers for every answer of the Worker. What a page may load and run is the script
 * policy in vite.config.ts, because SvelteKit has to put its nonce into it. The website sends the
 * same ones (its src/lib/server/headers.ts); change both.
 */
const HEADERS = {
	// Clickjacking on the admin forms; the policy below says the same to newer browsers.
	'x-frame-options': 'DENY',
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'strict-origin-when-cross-origin',
	// The camera reads tickets at the door, the microphone hears the tuner and the drills.
	'permissions-policy': 'camera=(self), geolocation=(), microphone=(self)',
	// Browsers keep to https for a year once they have seen the app there; ignored over http.
	'strict-transport-security': 'max-age=31536000'
};

/** Forms only go to the app itself, except where a member connects an app: that one leads back to it. */
const policy = (path: string) => `frame-ancestors 'none'${path === '/oauth/authorize' ? '' : "; form-action 'self'"}; report-uri /api/csp`;

/** The headers of an answer made on the spot. */
export const securityHeaders = (path = '/'): Record<string, string> => ({ ...HEADERS, 'content-security-policy': policy(path) });

/** The answer with them. The page's own policy stays beside this one: both hold. */
export function secured(response: Response, path: string, more: Record<string, string> = {}): Response {
	const add = (to: Response) => {
		// A route may have set a stricter one of its own.
		for (const [name, value] of Object.entries({ ...HEADERS, ...more })) if (!to.headers.has(name)) to.headers.set(name, value);
		to.headers.append('content-security-policy', policy(path));
		return to;
	};
	try {
		return add(response);
	} catch {
		// The headers of some answers (redirects, passed-on files) can't be changed.
		return add(new Response(response.body, response));
	}
}
