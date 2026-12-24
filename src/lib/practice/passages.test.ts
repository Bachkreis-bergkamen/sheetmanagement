import { describe, expect, it } from 'vitest';
import { addPassage, msToJump, passagesOf, PASSAGES_MAX, withPassages } from './passages.ts';

const loop = { start: 60, end: 70 };

describe('msToJump', () => {
	it.each([
		['in the loop at full speed', 65, 1, 5000],
		['at half speed the same stretch lasts twice as long', 65, 0.5, 10_000],
		['at the end', 70, 1, 0],
		['moved behind it on the player', 120, 1, 0],
		['moved before it', 10, 1, 0],
		['landed just before the start', 59.6, 1, 10_400]
	])('%s', (_, time, rate, ms) => {
		expect(msToJump(time, loop, rate)).toBeCloseTo(ms);
	});
});

describe('passages', () => {
	const b = { name: 'Buchstabe B', ...loop };

	it('come in the order of the music, and the same name replaces the old one', () => {
		const list = addPassage([b], { start: 5, end: 12 }, ' Anfang ')!;
		expect(list.map((each) => each.name)).toEqual(['Anfang', 'Buchstabe B']);
		expect(addPassage(list, { start: 61, end: 66 }, 'Buchstabe B')).toHaveLength(2);
	});

	it('need a name, and there is a limit per recording', () => {
		expect(addPassage([], loop, '  ')).toBeNull();
		const full = Array.from({ length: PASSAGES_MAX }, (_, i) => ({ name: `T${i}`, start: i, end: i + 5 }));
		expect(addPassage(full, loop, 'Noch eine')).toBeNull();
		expect(addPassage(full, loop, 'T3')).toHaveLength(PASSAGES_MAX);
	});

	it('are kept per recording, and an emptied recording is forgotten', () => {
		const stored = withPassages(withPassages(undefined, 'a', [b]), 'c', [b]);
		expect(passagesOf(stored, 'a')).toEqual([b]);
		expect(passagesOf(stored, 'other')).toEqual([]);
		expect(withPassages(stored, 'a', [])).toEqual({ c: [b] });
	});

	it('leave out what can’t be read', () => {
		expect(passagesOf('x', 'a')).toEqual([]);
		expect(passagesOf({ a: [b, { name: 'kaputt', start: 9, end: 3 }, null, { start: 1, end: 5 }] }, 'a')).toEqual([b]);
	});
});
