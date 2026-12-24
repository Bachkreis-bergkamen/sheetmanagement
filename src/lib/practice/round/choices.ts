import * as t from '#lib/i18n/texts.ts';
import type { ChordQuality, Question } from '#lib/practice/drills/decks.ts';
import type { Pitch } from '#lib/practice/drills/theory.ts';
import { chordFeedback, intervalFeedback, keyFeedback, keyLabel, melodyFeedback, noteFeedback, pitchFeedback, type Feedback } from './feedback.ts';

const tx = t.drills;

/** The questions answered by picking one of several answers; the others are played or tapped. */
export type Choosable = Extract<Question, { kind: 'notes' | 'keys' | 'ear' | 'chord' | 'dict' | 'trans' }>;
const CHOOSABLE: ReadonlySet<Question['kind']> = new Set<Choosable['kind']>(['notes', 'keys', 'ear', 'chord', 'dict', 'trans']);
export const isChoosable = (q: Question): q is Choosable => CHOOSABLE.has(q.kind);

/** A letter's step, a key's fifths, an interval's semitones, a chord's quality, a melody's place or a pitch class. */
export type Choice = number | ChordQuality;

export interface Choices {
	/** What is asked, for a screen reader. */
	label: string;
	/** `melody`: written out on a small staff instead of named. */
	options: { value: Choice; label: string; melody?: Pitch[] }[];
	right: Choice;
}

/** "Stimme in D" for a part's key; null for "which note sounds". */
export const partLabel = (q: Extract<Question, { kind: 'trans' }>) => (q.part ? tx.partIn(tx.noteName(q.part.step, q.part.alter)) : null);

/** The answers a question offers, in the order they're shown. */
export function choicesOf(q: Choosable): Choices {
	switch (q.kind) {
		case 'notes':
			return { label: tx.whichNote, options: tx.letters.map((label, value) => ({ value, label })), right: q.pitch.step };
		case 'keys':
			return { label: tx.whichKey(q.mode), options: q.options.map((value) => ({ value, label: keyLabel(value, q.mode) })), right: q.fifths };
		case 'ear':
			return { label: tx.whichInterval(q.harmonic), options: q.options.map((value) => ({ value, label: tx.intervals[value] })), right: q.semitones };
		case 'chord':
			return { label: tx.whichChord, options: q.options.map((value) => ({ value, label: tx.chordQualities[value] })), right: q.quality };
		case 'dict':
			return { label: tx.whichMelody, options: q.options.map((melody, value) => ({ value, label: tx.melodyLabel(value + 1), melody })), right: q.answer };
		case 'trans':
			return { label: tx.transQuestion(partLabel(q)), options: t.practice.tuner.notes.map((label, value) => ({ value, label })), right: q.answer };
	}
}

/** What is said to the answer picked, or to null for "don't know". */
export function choiceFeedback(q: Choosable, choice: Choice | null, instrumentName: string): Feedback {
	if (q.kind === 'chord') return chordFeedback(q, choice as ChordQuality | null);
	const picked = choice as number | null;
	switch (q.kind) {
		case 'notes':
			return noteFeedback(q, picked);
		case 'keys':
			return keyFeedback(q, picked);
		case 'ear':
			return intervalFeedback(q, picked);
		case 'dict':
			return melodyFeedback(q, picked);
		case 'trans':
			return pitchFeedback(q, picked, instrumentName);
	}
}
