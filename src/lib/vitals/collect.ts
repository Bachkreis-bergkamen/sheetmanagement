/**
 * Measures how fast the app is on this device (#187), the way the browser's own Core Web
 * Vitals do, without a library: LCP and TTFB once for the page the app was opened on (and the
 * server's own share of TTFB, from its Server-Timing header), INP for
 * every route visited. Sent as one small beacon when the route changes or the app is hidden.
 * Only route patterns and times leave the device.
 */
import { inpOf, type Device } from './vitals.ts';

interface Landing {
	route: string;
	lcp: number | null;
	ttfb: number | null;
	server: number | null;
}

/** The steps hooks.server.ts times in its Server-Timing header. */
const HOOK_MARKS = new Set(['settings', 'access', 'page']);

let started = false;
/** The page the app was opened on, until its LCP and TTFB are sent. */
let landing: Landing | null = null;
/** The route on screen and the slowest duration per interaction on it. */
let current: { route: string; interactions: Map<number, number> } | null = null;
/**
 * Pages whose main content is drawn on a canvas, which the browser's LCP doesn't see: it took
 * whatever text came last, up to 20 s in. They say themselves when the music is there (musicShown).
 */
const DRAWN = new Set(['/ueben/[id]']);

/**
 * A picture that only decorates the page, like the composer's portrait behind a piece's name: larger
 * than any line of text, and fetched from elsewhere, so it made the piece page look 10 s slow (#634)
 * while everything to read or tap had long been there. Marked data-decoration, it doesn't count.
 */
const decorates = (entry: PerformanceEntry) => !!(entry as PerformanceEntry & { element?: Element | null }).element?.closest('[data-decoration]');

/** The first tap, key or route change ends LCP, as in the browser's own measure. */
let lcpFinal = false;

const device = (): Device => (matchMedia('(pointer: coarse)').matches ? 'phone' : 'desktop');

function observe(type: string, take: (entries: PerformanceEntry[]) => void, options: Record<string, unknown> = {}) {
	try {
		new PerformanceObserver((list) => take(list.getEntries())).observe({ type, buffered: true, ...options } as PerformanceObserverInit);
	} catch {
		// Not measured in this browser (Safari has no LCP or INP yet): nothing is sent for it.
	}
}

/** Starts measuring, once per app start, on the route the app opened. */
export function startVitals(route: string) {
	if (started || typeof PerformanceObserver === 'undefined' || typeof navigator.sendBeacon !== 'function') return;
	started = true;
	const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
	// Opened in a background tab: the page wasn't waited for, so its load says nothing.
	const visible = document.visibilityState === 'visible';
	const ttfb = visible && navigation && navigation.responseStart > 0 ? navigation.responseStart : null;
	// The hook's marks add up to the server's time; none when a cache answered. Cloudflare adds marks of its own.
	const marks = (navigation?.serverTiming ?? []).filter((mark) => HOOK_MARKS.has(mark.name));
	landing = { route, lcp: null, ttfb, server: ttfb !== null && marks.length ? marks.reduce((sum, mark) => sum + mark.duration, 0) : null };
	current = { route, interactions: new Map() };
	if (visible) {
		observe('largest-contentful-paint', (entries) => {
			const last = entries.findLast((entry) => !decorates(entry));
			if (!lcpFinal && landing && !DRAWN.has(landing.route) && last) landing.lcp = last.startTime;
		});
	}
	observe(
		'event',
		(entries) => {
			for (const entry of entries as (PerformanceEntry & { interactionId?: number })[]) {
				if (!entry.interactionId || !current) continue;
				current.interactions.set(entry.interactionId, Math.max(current.interactions.get(entry.interactionId) ?? 0, entry.duration));
			}
		},
		{ durationThreshold: 40 }
	);
	for (const type of ['keydown', 'pointerdown']) addEventListener(type, () => (lcpFinal = true), { once: true, capture: true });
	addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'hidden') flush(current?.route ?? null);
	});
}

/** The first page of music is on screen: on the practice view, that is its main content. */
export function musicShown() {
	if (landing && landing.lcp === null && landing.ttfb !== null && DRAWN.has(landing.route)) landing.lcp = performance.now();
}

/** Another route is on screen: what was measured on the last one goes. */
export function vitalsNavigated(route: string) {
	if (!current || route === current.route) return;
	flush(route);
}

function flush(next: string | null) {
	lcpFinal = true;
	const items: { route: string; lcp?: number; ttfb?: number; server?: number; inp?: number }[] = [];
	if (landing && (landing.lcp !== null || landing.ttfb !== null)) {
		items.push({ route: landing.route, ...(landing.lcp !== null ? { lcp: Math.round(landing.lcp) } : {}), ...(landing.ttfb !== null ? { ttfb: Math.round(landing.ttfb) } : {}), ...(landing.server !== null ? { server: Math.round(landing.server) } : {}) });
	}
	landing = null;
	const inp = current ? inpOf([...current.interactions.values()]) : null;
	if (current && inp !== null) {
		const same = items.find((item) => item.route === current!.route);
		if (same) same.inp = Math.round(inp);
		else items.push({ route: current.route, inp: Math.round(inp) });
	}
	if (current) current = { route: next ?? current.route, interactions: new Map() };
	if (!items.length || !navigator.onLine) return;
	navigator.sendBeacon('/api/tempo', new Blob([JSON.stringify({ device: device(), items })], { type: 'application/json' }));
}
