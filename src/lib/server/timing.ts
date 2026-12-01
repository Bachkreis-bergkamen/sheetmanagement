/**
 * How long the parts of an answer took (#187), for the browser's network panel and field
 * measurements: settings from the cache, sign-in, then loading and rendering the page.
 * Durations only, nothing about the person.
 */
export function serverTiming(marks: [name: string, ms: number][]): string {
	return marks.map(([name, ms]) => `${name};dur=${Math.round(ms * 10) / 10}`).join(', ');
}

/** The reads a page's loads timed, by name: they run side by side within "page", so they aren't summed. */
export type Reads = Map<string, number>;

/**
 * Times one of a load's reads (#187): from now until it settles, kept under `name` in the
 * request's reads, so a slow page says which read held it up. The value passes through untouched;
 * a read that fails is timed too. Without `locals.reads` (tests, jobs) it only passes through.
 */
export function timed<T>(locals: { reads?: Reads }, name: string, read: Promise<T> | T): Promise<T> {
	const reads = locals.reads;
	if (!reads) return Promise.resolve(read);
	const start = performance.now();
	const done = () => reads.set(name, Math.max(reads.get(name) ?? 0, performance.now() - start));
	return Promise.resolve(read).finally(done);
}

/** As marks for the Server-Timing header: "read.library" next to the hook's own, slowest first. */
export function readMarks(reads: Reads): [string, number][] {
	return [...reads].sort((a, b) => b[1] - a[1]).map(([name, ms]) => [`read.${name}`, ms]);
}

/** A page slower than this on the server is logged with its reads, for Workers Logs. */
export const SLOW_PAGE_MS = 1000;

/** One line for the log: "Slow page /kalender/[id]: settings 3 ms, access 40 ms, page 1210 ms (library 1180 ms, answers 90 ms)". */
export function slowPageLine(route: string, marks: [string, number][], reads: Reads): string {
	const ms = (value: number) => `${Math.round(value)} ms`;
	const parts = marks.map(([name, value]) => `${name} ${ms(value)}`).join(', ');
	const timedReads = readMarks(reads).map(([name, value]) => `${name.slice('read.'.length)} ${ms(value)}`);
	return `Slow page ${route}: ${parts}${timedReads.length ? ` (${timedReads.join(', ')})` : ''}`;
}
