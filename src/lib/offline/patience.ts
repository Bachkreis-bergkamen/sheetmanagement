/**
 * How long a kept page or a saved part may take before the copy on the device is shown instead
 * (#303): on a hall's weak Wi-Fi a request often hangs rather than fails.
 */
export const PATIENCE_MS = 4000;

/**
 * The network's answer, or after `ms` the copy on the device when there is one (#303); the
 * network's answer still arrives, and the service worker keeps it for next time. Without a copy it
 * waits for the network; a failed request falls back to the copy straight away, or rejects.
 */
export async function networkOr(fresh: Promise<Response>, kept: () => Promise<Response | undefined>, ms = PATIENCE_MS): Promise<Response> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<'late'>((resolve) => (timer = setTimeout(() => resolve('late'), ms)));
	const first = await Promise.race([fresh.catch(() => 'failed' as const), late]);
	clearTimeout(timer);
	if (first instanceof Response) return first;
	return (await kept()) ?? fresh;
}

/**
 * How long a request that sends what waited on the device (answers, pen marks, practice time,
 * check-ins at the door) may take, answer included, before it counts as failed and waits for the
 * next try. On a hall's weak Wi-Fi a request often hangs rather than fails (#303); without a limit
 * the one hanging held up every later try until the page was opened again.
 */
export const SEND_MS = 30_000;

/**
 * fetch(), given up after `ms`: the request and the reading of its answer are aborted then, and the
 * promise (or the body's) rejects. Only for requests safe to send again.
 */
export function sendWithin(input: RequestInfo | URL, init: RequestInit = {}, ms = SEND_MS): Promise<Response> {
	const controller = new AbortController();
	// Not cleared on the answer: reading its body is covered too. Aborting a finished request does nothing.
	setTimeout(() => controller.abort(new DOMException('The request took too long.', 'TimeoutError')), ms);
	return fetch(input, { ...init, signal: controller.signal });
}

/**
 * The pages shown from the device at once and brought up to date afterwards (#187): the start
 * page, "Meine Noten" and a piece's page, the member pages the worker keeps every day anyway.
 */
export const atOncePage = (path: string) => path === '/' || path === '/meine-noten' || /^\/stuecke\/[^/]+$/.test(path);
/** A copy older than this waits for the network as before: a week-old start page would mislead. */
export const AT_ONCE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Whether a page is opened from its copy on the device straight away instead of waiting for the
 * server (#187): one of atOncePage's, opened plainly (no query, not a reload, which asks for
 * fresh), online, with a copy kept within a week. The page then asks for its data and swaps it in.
 */
export function showAtOnce(page: { path: string; search: string; cache: RequestCache }, keptAt: number | null, now: number, online: boolean): boolean {
	if (!online || !atOncePage(page.path) || page.search) return false;
	if (page.cache === 'reload' || page.cache === 'no-cache' || page.cache === 'no-store') return false;
	return keptAt !== null && Number.isFinite(keptAt) && now - keptAt >= 0 && now - keptAt < AT_ONCE_MAX_AGE_MS;
}
