import { describe, expect, it } from 'vitest';
import { questionFor } from '#lib/practice/drills/decks.ts';
import { choiceFeedback, choicesOf, isChoosable, type Choosable } from './choices.ts';

/** Random, but the same every time. */
function seeded(seed: number) {
	return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const ask = (id: string) => questionFor(id, 'treble', seeded(7)) as Choosable;
const CHOSEN = ['notes:treble:2', 'keys:2:major', 'ear:7:melodic', 'chord:diminished', 'dict:4:step', 'trans:clarinet:concert:2'];

describe('choicesOf', () => {
	it.each(CHOSEN)('offers the right answer to %s once, and says so when it is picked', (id) => {
		const q = ask(id);
		const { options, right, label } = choicesOf(q);
		expect(label).toBeTruthy();
		expect(options.filter((option) => option.value === right)).toHaveLength(1);
		expect(new Set(options.map((option) => option.label)).size).toBe(options.length);
		for (const { value } of options) expect(choiceFeedback(q, value, 'Klarinette').correct).toBe(value === right);
		// "Don't know" is never right.
		expect(choiceFeedback(q, null, 'Klarinette')).toMatchObject({ correct: false, text: expect.stringMatching(/./) });
	});

	it('writes melodies out and names everything else', () => {
		expect(choicesOf(ask('dict:4:step')).options.every((option) => option.melody?.length === 4)).toBe(true);
		expect(choicesOf(ask('chord:diminished')).options.some((option) => option.melody)).toBe(false);
	});
});

it('leaves questions to play or tap alone', () => {
	const others = ['play:violin:treble:3', 'rhythm:4-4-r4-4', 'pulse:90:2', 'scale:violin:1:major', 'tune:violin:fifth'];
	expect(others.filter((id) => isChoosable(questionFor(id, 'treble')!))).toEqual([]);
	expect(CHOSEN.every((id) => isChoosable(ask(id)))).toBe(true);
});
