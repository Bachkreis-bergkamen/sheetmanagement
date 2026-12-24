import { cleanText } from '#lib/album/album.ts';

/**
 * Practising with a Hörbeispiel (#614): slower, and one passage in a loop. The times and names
 * are kept in this browser only; the player itself is in recording-remote.svelte.ts.
 */

export const RATES = [0.5, 0.75, 1] as const;

/** A stretch of a recording, in seconds. */
export interface Loop {
	start: number;
	end: number;
}

export interface Passage extends Loop {
	/** "Letter B". */
	name: string;
}

/** Shorter than this isn't a passage but a double tap. */
export const MIN_LOOP = 1;
export const PASSAGE_NAME_MAX = 40;
export const PASSAGES_MAX = 20;
/** localStorage: the passages of every recording, by its YouTube id or file. */
export const PASSAGES_KEY = 'recording-passages';

/** This far outside the loop still counts as in it: players report their time late and land beside where they were sent. */
const SLACK = 0.75;

/** Milliseconds until the player has to go back to the loop's start; 0 when it is already past it or was moved out of it. */
export function msToJump(time: number, loop: Loop, rate: number): number {
	if (time >= loop.end || time < loop.start - SLACK) return 0;
	return ((loop.end - time) / rate) * 1000;
}

const isPassage = (value: unknown): value is Passage => {
	const { name, start, end } = (value ?? {}) as Partial<Passage>;
	return typeof name === 'string' && !!name && Number.isFinite(start) && Number.isFinite(end) && start! >= 0 && end! - start! >= MIN_LOOP;
};

/** What was stored, for one recording; anything unreadable is left out. */
export function passagesOf(stored: unknown, recording: string): Passage[] {
	const list = stored && typeof stored === 'object' && Object.hasOwn(stored, recording) ? (stored as Record<string, unknown>)[recording] : [];
	return Array.isArray(list) ? list.filter(isPassage).map(({ name, start, end }) => ({ name, start, end })) : [];
}

/** What to store once this recording has these passages. */
export function withPassages(stored: unknown, recording: string, passages: Passage[]): Record<string, unknown> {
	const { [recording]: _, ...others } = (stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}) as Record<string, unknown>;
	return passages.length ? { ...others, [recording]: passages } : others;
}

/** The passages with a new one, in the order they come in the music; the same name again replaces it. Null for an empty or too long name, or too many. */
export function addPassage(passages: Passage[], loop: Loop, name: string): Passage[] | null {
	const clean = cleanText(name, PASSAGE_NAME_MAX);
	const others = passages.filter((each) => each.name !== clean);
	if (!clean || others.length >= PASSAGES_MAX) return null;
	return [...others, { name: clean, start: loop.start, end: loop.end }].sort((a, b) => a.start - b.start || a.end - b.end);
}
