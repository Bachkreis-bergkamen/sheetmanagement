/**
 * Who calls a public endpoint, for its rate limit. From the internet, Cloudflare's own header;
 * through the website's service binding there is none, and the website passes its visitor's
 * address on. A direct caller can't fake the first.
 */
export function visitorAddress(request: Request, getClientAddress: () => string): string {
	const known = request.headers.get('cf-connecting-ip') || request.headers.get('x-visitor-ip');
	if (known) return known;
	try {
		return getClientAddress();
	} catch {
		return 'unknown';
	}
}

/** Cloudflare puts this header on every request from the internet, and not on a service binding's. */
export const fromInternet = (request: Request) => request.headers.has('cf-connecting-ip');
