import type { Question } from '#lib/practice/drills/decks.ts';

/** Drills where the question is heard, not read: the next one is a sound of its own. */
export const isHeard = (q: Question) => q.kind === 'ear' || q.kind === 'chord' || q.kind === 'dict';

/** How long a question's sound rings after its last note starts. */
const RING_MS = 1200;
/** Silence between the replayed answer and the next question, so the two don't run together. */
export const PAUSE_MS = 700;

/** Until what a heard question plays has died away (see DrillRound's `sound`). */
export function soundMs(q: Question): number {
	if (q.kind === 'ear') return (q.harmonic ? 0 : 700) + RING_MS;
	if (q.kind === 'chord') return 1600 + RING_MS;
	if (q.kind === 'dict') return (q.options[q.answer].length - 1) * 600 + RING_MS;
	return RING_MS;
}

/**
 * Whether the question is played again after an answer: a rhythm tapped right was just heard,
 * and a wrong one is played as it should be; a heard question only if the member wants it, as
 * the next one follows with a sound of its own; never the pulse, which has no tune.
 */
export function replaysAfter(q: Question, correct: boolean, withSound: boolean, replayHeard: boolean) {
	return withSound && q.kind !== 'pulse' && (q.kind !== 'rhythm' || !correct) && (!isHeard(q) || replayHeard);
}

/** Time to read what went wrong, or a scale's notes and cents, or the pulse's line, before going on by itself. */
export const READ_MS = { wrong: 3500, scale: 4500, pulse: 4500 } as const;

/**
 * How long an answer stays before the round goes on by itself, in milliseconds. A right one
 * goes on quickly, a little later for a new item to look at, taps to see, or the try at a new
 * note. With `auto` off (the member turned "Automatisch weiter" off), null after a scale, the
 * pulse and a wrong answer: it waits for "Weiter". With it on (the default), these get time to
 * be read instead. Whatever is replayed (`sounding`: how long it plays, else a heard
 * question's ring) has died away before the next one, with a moment between.
 */
export function autoNextMs(
	q: Question,
	correct: boolean,
	{ trying, isNew, replayed, auto = false, sounding }: { trying: boolean; isNew: boolean; replayed: boolean; auto?: boolean; sounding?: number }
): number | null {
	const reading = !correct || q.kind === 'scale' || q.kind === 'pulse';
	if (reading && !auto) return null;
	const wait = reading
		? q.kind === 'scale' || q.kind === 'pulse'
			? READ_MS[q.kind] + (correct ? 0 : 1500)
			: READ_MS.wrong
		: trying
			? 2600
			: q.kind === 'rhythm'
				? 1800
				: isNew
					? 1600
					: 800;
	if (!replayed) return wait;
	const ring = sounding ?? (isHeard(q) ? soundMs(q) : null);
	return ring === null ? wait : Math.max(wait, ring + PAUSE_MS);
}
