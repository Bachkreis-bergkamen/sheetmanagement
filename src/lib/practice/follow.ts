import type { MusicLine } from '#lib/music/staff-lines.ts';
import type { Recording } from '#lib/repertoire/recordings.ts';

/**
 * The bar that follows a Hörbeispiel through a part. Someone taps each line as it begins, once;
 * from then on the bar runs along for everyone who opens the same part with the same recording.
 * Between two taps it moves evenly, so within a line it is only about right when the tempo changes.
 */

/** A line of music as it begins in the recording. A repeated line has a cue each time. */
export interface Cue extends MusicLine {
	/** Seconds into the recording. */
	at: number;
	page: number;
}
export interface Follow {
	cues: Cue[];
	/** When the last line ends. */
	end: number;
}

/** Two taps closer than this are one, corrected. */
export const MIN_STEP = 0.4;
export const MAX_CUES = 1500;
const MAX_SECONDS = 6 * 60 * 60;
const MAX_PAGES = 500;

/** What a follow is kept under besides the part: the recording, a movement within a longer video by where it starts. */
export const youtubeKey = ({ youtube, start }: Pick<Recording, 'youtube' | 'start'>) => `${youtube}${start ? `@${start}` : ''}`;

/** Where the bar is: which cue, and how far across its line, in parts of the page's width. Null before the first line and after the last. */
export function barAt({ cues, end }: Follow, time: number): { index: number; cue: Cue; x: number } | null {
	if (!cues.length || time < cues[0].at || time >= end) return null;
	let low = 0;
	let high = cues.length - 1;
	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		if (cues[middle].at <= time) low = middle;
		else high = middle - 1;
	}
	const cue = cues[low];
	const until = cues[low + 1]?.at ?? end;
	return { index: low, cue, x: cue.x0 + ((cue.x1 - cue.x0) * (time - cue.at)) / (until - cue.at) };
}

/** The cues with one more. Those after it go: the recording was moved back, and they are tapped again. */
export const withCue = (cues: Cue[], cue: Cue): Cue[] => [...cues.filter((each) => each.at < cue.at - MIN_STEP), cue];

/** The line at this height of the page; where none was found, one is assumed there. */
export function lineAt(lines: MusicLine[], y: number): MusicLine {
	const away = (line: MusicLine) => Math.max(line.y0 - y, y - line.y1, 0);
	const nearest = lines.reduce<MusicLine | null>((best, line) => (!best || away(line) < away(best) ? line : best), null);
	if (nearest && away(nearest) < 0.04) return nearest;
	return { x0: 0.12, x1: 0.94, y0: Math.max(0, y - 0.025), y1: Math.min(1, y + 0.025) };
}

/**
 * The line after the last one tapped, on its page or the next with music; without one, the first
 * from page `from`. `wait` names a page whose lines aren't known yet; null at the end of the part.
 */
export function lineAfter(last: Cue | null, from: number, pages: number, linesOf: (page: number) => MusicLine[] | undefined): { page: number; line: MusicLine } | { wait: number } | null {
	for (let page = last?.page ?? from; page <= pages; page++) {
		const lines = linesOf(page);
		if (!lines) return { wait: page };
		const line = last?.page === page ? lines.find((each) => (each.y0 + each.y1) / 2 > last.y1) : lines[0];
		if (line) return { page, line };
	}
	return null;
}

const within = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && value >= min && value <= max;
const rounded = (value: number, digits: number) => Number(value.toFixed(digits));

/** A follow from a request or the database, checked: lines on the page, in the order of time. Null when anything is off. */
export function parseFollow(value: unknown): Follow | null {
	const { cues, end } = (value ?? {}) as { cues?: unknown; end?: unknown };
	if (!Array.isArray(cues) || !cues.length || cues.length > MAX_CUES || !within(end, 0, MAX_SECONDS)) return null;
	const clean: Cue[] = [];
	for (const each of cues) {
		const { at, page, x0, x1, y0, y1 } = (each ?? {}) as Partial<Cue>;
		if (!within(at, 0, MAX_SECONDS) || !within(page, 1, MAX_PAGES) || !Number.isInteger(page)) return null;
		if (!within(x0, 0, 1) || !within(x1, x0, 1) || !within(y0, 0, 1) || !within(y1, y0, 1)) return null;
		if (at <= (clean[clean.length - 1]?.at ?? -1)) return null;
		clean.push({ at: rounded(at, 2), page, x0: rounded(x0, 4), x1: rounded(x1, 4), y0: rounded(y0, 4), y1: rounded(y1, 4) });
	}
	return end > clean[clean.length - 1].at ? { cues: clean, end: rounded(end, 2) } : null;
}
