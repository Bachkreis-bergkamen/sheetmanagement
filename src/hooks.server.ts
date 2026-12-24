import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { resolveAccess, withoutParentArea } from '#lib/access/access.ts';
import { LANGUAGE } from '#lib/i18n/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { movedPath } from '#lib/nav.ts';
import { isPublicPath, pageOf, refusalOf } from '#lib/pages.ts';
import { readAhead } from '#lib/server/ahead.ts';
import { accessFromCookies, authConfig, SESSION_COOKIE } from '#lib/server/auth/index.ts';
import { gate } from '#lib/server/auth/gate.ts';
import { canonicalUrl } from '#lib/server/canonical.ts';
import { appEnv, isOn, runInBackground } from '#lib/server/env.ts';
import { messageOf, recordError } from '#lib/server/errors.ts';
import { isScheduledCall } from '#lib/server/jobs/token.ts';
import { API_PATHS, appAccess, fromPageTool, notForApps, openToApps, readOnly, sharedAppAccess } from '#lib/server/oauth/member.ts';
import { bearer, oauthSetup } from '#lib/server/oauth/oauth.ts';
import { accessForDate } from '#lib/server/library.ts';
import { refreshStoredSettings } from '#lib/server/repertoire.ts';
import { once, peekRequestId, requestKey } from '#lib/server/requests.ts';
import { readMarks, serverTiming, SLOW_PAGE_MS, slowPageLine } from '#lib/server/timing.ts';

/** Sent with every response: no framing (clickjacking on the admin forms), no MIME sniffing. */
const SECURITY_HEADERS = {
	'content-security-policy': "frame-ancestors 'none'",
	'x-frame-options': 'DENY',
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'strict-origin-when-cross-origin'
};

/** Addresses that take a bearer token of their own kind: MCP, OAuth, the health check. */
const OWN_TOKENS = /^\/(mcp|oauth|\.well-known|api\/health)(\/|$)/;

function withHeaders(response: Response, headers: Record<string, string>): Response {
	for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
	return response;
}

export const handle: Handle = async ({ event, resolve }) => {
	const marks: [string, number][] = [];
	let last = performance.now();
	const mark = (name: string) => {
		const now = performance.now();
		marks.push([name, now - last]);
		last = now;
	};
	// The old workers.dev address, once the app has its own domain; 308 keeps the method, like below.
	const canonical = canonicalUrl(event.url, appEnv().APP_URL);
	if (canonical) return new Response(null, { status: 308, headers: { location: canonical, ...SECURITY_HEADERS } });
	// Old addresses of moved pages; 308 keeps the method, so a form posted to the old page still arrives.
	const moved = movedPath(event.url.pathname);
	if (moved) return new Response(null, { status: 308, headers: { location: moved + event.url.search, ...SECURITY_HEADERS } });
	if (event.request.method === 'GET' && !event.url.pathname.startsWith('/api/') && event.cookies.get(SESSION_COOKIE)) readAhead();
	// Name, colours and features from /einstellungen, from the cached sheet (#75, #134).
	if (event.url.pathname !== '/api/health') await refreshStoredSettings();
	mark('settings');
	const auth = authConfig();
	event.locals.auth = auth.mode;
	const write = event.request.method !== 'GET' && event.request.method !== 'HEAD';
	// An app acting for a member (docs/wiki/API.md): its bearer token stands in for the session on
	// the REST API and on the pages its tools read and send, so it gets exactly the member's rights
	// and every check below. Only while apps may connect at all; /mcp and the OAuth addresses read
	// their tokens themselves.
	if (bearer(event.request) && oauthSetup() && !OWN_TOKENS.test(event.url.pathname)) {
		if (!API_PATHS.test(event.url.pathname) && !fromPageTool(event.request)) {
			return withHeaders(notForApps('Apps use /mcp or the REST API under /api/v1 with this token; their read_page and submit_form reach every page.'), SECURITY_HEADERS);
		}
		if (!openToApps(event.url.pathname, event.url.search)) return withHeaders(notForApps(), SECURITY_HEADERS);
		// A page tool's request: its /mcp or /api/v1 call has just checked the same token.
		const shared = sharedAppAccess(event.request);
		const found = shared ? { ok: true as const, app: shared } : await appAccess(event.request, event.url.origin);
		if (!found.ok) return withHeaders(found.response, SECURITY_HEADERS);
		// The REST API takes POST for reading tools too: callTool checks each tool's scope itself.
		if (write && !API_PATHS.test(event.url.pathname) && !found.app.scopes.includes('write')) return withHeaders(readOnly(event.url.origin), SECURITY_HEADERS);
		event.locals.access = found.app.access;
		event.locals.app = found.app;
	} else {
		// The health check must answer even while Google doesn't.
		event.locals.access =
			event.url.pathname === '/api/health' ? resolveAccess(null, null, []) : await accessFromCookies(event.cookies, auth);
	}
	// The parents' area turned off (#395): parent accounts have no access, members keep theirs.
	if (event.locals.access.parent && !isOn('parents')) event.locals.access = withoutParentArea(event.locals.access);
	// A date's pages, its programme, plan and attendance (#305): a role limited to some orchestras
	// counts there only for theirs, so every check on those pages goes by the date's orchestra.
	if (event.locals.access.scopes && event.route.id?.startsWith('/kalender/[id]') && event.params.id) {
		event.locals.access = await accessForDate(event.locals.access, event.params.id);
	}
	mark('access');

	// Every request, reads included, passes the sign-in check here (GHSA-j5xv-r2gr-2rpm): the root
	// layout's load can be skipped by a data request, and endpoints never run it. The layout's
	// redirects stay for the nicer page.
	// The Cron Trigger's own call to /api/jobs (#160) has no session; its token is the proof.
	const scheduled = isScheduledCall(event.request);
	if (auth.mode === 'on' && !isPublicPath(event.url.pathname) && !scheduled) {
		const verdict = gate(event.locals.access, event.url.pathname, event.url.search);
		if (!verdict.pass) {
			const { status, location } = verdict;
			// Client-side navigation: the redirect as SvelteKit's own data answer, so the app follows it.
			if (location && event.isDataRequest) {
				return Response.json({ type: 'redirect', location }, { headers: { 'cache-control': 'private, no-store', ...SECURITY_HEADERS } });
			}
			// A page opened in the browser goes where the layout would send it; API calls and writes get the status.
			if (location && !write && !event.url.pathname.startsWith('/api/')) {
				return new Response(null, { status: 303, headers: { location, ...SECURITY_HEADERS } });
			}
			const text = status === 503 ? t.error.unavailable : status === 401 ? t.messages.signInFirst : t.error.forbidden;
			return new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } });
		}
	}
	// The page registry (#lib/pages.ts, docs/adr/0001): a part of the app this orchestra turned off
	// (#134) answers 404, a Seite without a right that opens it 401 or 403. For loads, data
	// requests, form actions and endpoints alike; the routes check only what depends on the record.
	const refused = refusalOf(event.route.id, event.locals.access, auth.mode, isOn);
	if (refused) {
		const text = refused === 404 ? t.error.notFound : t.messages.noRight;
		// Client-side navigation: SvelteKit shows its error page from a JSON answer.
		if (event.isDataRequest) return Response.json({ message: text }, { status: refused, headers: { 'cache-control': 'private, no-store', ...SECURITY_HEADERS } });
		// A Seite opened in the browser: the app's error page in its place, as its own load would
		// throw it. Rendered by a route of its own, so the refused Seite's load never runs.
		if (!write && !pageOf(event.route.id)?.endpoint) {
			const shown = await event.fetch(new URL(`/verweigert/${refused === 404 ? 404 : 403}`, event.url.origin), { headers: { accept: 'text/html' } });
			return withHeaders(new Response(shown.body, { status: refused, headers: shown.headers }), SECURITY_HEADERS);
		}
		return new Response(text, { status: refused, headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } });
	}
	// The page's language for screen readers, hyphenation and translation tools (#124).
	const render = () => resolve(event, { transformPageChunk: ({ html }) => html.replace('%lang%', LANGUAGE) });
	// A form sent from the app carries a request id: a repeat gets the first one's answer (#191).
	// Without sign-in (demo, dev) everyone is one account; the ids are random, so they don't meet.
	const account = event.locals.access.user?.email ?? (auth.mode === 'on' ? null : 'anonymous');
	const requestId = write && account && event.request.headers.get('x-sveltekit-action') === 'true' ? await peekRequestId(event.request) : null;
	// The loads time their reads in here (#187), so a slow page says which one held it up.
	const reads = (event.locals.reads = new Map());
	const response = requestId ? await once(await requestKey(account!, requestId), render) : await render();
	mark('page');
	if (!write && marks[marks.length - 1][1] > SLOW_PAGE_MS) console.warn(slowPageLine(event.route.id ?? event.url.pathname, marks, reads));
	const headers: Record<string, string> = { ...SECURITY_HEADERS, 'server-timing': serverTiming([...marks, ...readMarks(reads)]) };
	for (const [name, value] of Object.entries(headers)) {
		// Redirects and some responses have immutable headers; those carry no page anyway.
		try {
			if (!response.headers.has(name)) response.headers.set(name, value);
		} catch {
			break;
		}
	}
	return response;
};

/**
 * Unexpected errors go to the error log (#191) by kind, so admins see them on /status before
 * members report them. 404s and errors thrown on purpose with error() don't come here.
 */
export const handleError: HandleServerError = ({ kind, error, event }) => {
	if (kind !== 'unknown') return;
	console.error(error);
	runInBackground(recordError({ source: 'server', place: event.route.id ?? event.url.pathname, message: messageOf(error), status: 500 }));
};
