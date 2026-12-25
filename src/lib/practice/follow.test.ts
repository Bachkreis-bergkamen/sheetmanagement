import { describe, expect, it } from 'vitest';
import { barAt, lineAfter, lineAt, parseFollow, withCue, youtubeKey, type Cue } from './follow.ts';

const line = (n: number) => ({ x0: 0.2, x1: 0.8, y0: n / 10, y1: n / 10 + 0.05 });
const cue = (at: number, page: number, n: number): Cue => ({ at, page, ...line(n) });
const follow = { cues: [cue(5, 1, 1), cue(15, 1, 2), cue(25, 2, 1)], end: 30 };

describe('barAt', () => {
	it.each([
		[4.9, null],
		[5, [0, 0.2]],
		[10, [0, 0.5]],
		[15, [1, 0.2]],
		[27.5, [2, 0.5]],
		[30, null]
	] as const)('at %s seconds is at %s', (time, expected) => {
		const bar = barAt(follow, time);
		if (!expected) return expect(bar).toBeNull();
		expect(bar!.index).toBe(expected[0]);
		expect(bar!.x).toBeCloseTo(expected[1]);
	});
});

describe('tapping lines', () => {
	it('keeps the lines before a tap and drops those after it, when the recording was moved back', () => {
		expect(withCue(follow.cues, cue(14, 1, 3)).map((each) => each.at)).toEqual([5, 14]);
	});

	it('takes a second tap right after the first as its correction', () => {
		expect(withCue(follow.cues, cue(25.2, 2, 2)).map((each) => [each.at, each.y0])).toEqual([[5, 0.1], [15, 0.2], [25.2, 0.2]]);
	});

	it('finds the line under a finger, also a little beside it, and assumes one where none was read', () => {
		expect(lineAt([line(1), line(2)], 0.12)).toEqual(line(1));
		expect(lineAt([line(1), line(2)], 0.19)).toEqual(line(2));
		const assumed = lineAt([line(1)], 0.6);
		expect(assumed.y0).toBeLessThan(0.6);
		expect(assumed.y1).toBeGreaterThan(0.6);
	});

	it('goes on to the next line, over a page without music, to the end', () => {
		const lines: Record<number, ReturnType<typeof line>[]> = { 1: [], 2: [line(1), line(2)], 3: [], 4: [line(1)] };
		const next = (last: Cue | null) => lineAfter(last, 1, 4, (page) => lines[page]);
		expect(next(null)).toEqual({ page: 2, line: line(1) });
		expect(next(cue(1, 2, 1))).toEqual({ page: 2, line: line(2) });
		expect(next(cue(1, 2, 2))).toEqual({ page: 4, line: line(1) });
		expect(next(cue(1, 4, 1))).toBeNull();
	});

	it('names the page it has to read first', () => {
		expect(lineAfter(cue(1, 1, 5), 1, 3, (page) => (page === 1 ? [line(5)] : undefined))).toEqual({ wait: 2 });
	});
});

describe('parseFollow', () => {
	it('takes what the viewer sends', () => {
		expect(parseFollow(JSON.parse(JSON.stringify(follow)))).toEqual({ ...follow, cues: follow.cues.map((each) => ({ ...each, y1: Number(each.y1.toFixed(4)) })) });
	});

	it.each([
		['nothing', null],
		['no lines', { cues: [], end: 3 }],
		['lines out of order', { cues: [cue(5, 1, 1), cue(4, 1, 2)], end: 9 }],
		['an end before the last line', { cues: [cue(5, 1, 1)], end: 5 }],
		['a line off the page', { cues: [{ ...cue(5, 1, 1), x1: 1.2 }], end: 9 }],
		['half a page number', { cues: [cue(5, 1.5, 1)], end: 9 }],
		['no number', { cues: [{ ...cue(5, 1, 1), at: '5' }], end: 9 }]
	])('refuses %s', (_, value) => {
		expect(parseFollow(value)).toBeNull();
	});
});

it('tells the movements within one video apart', () => {
	expect(youtubeKey({ youtube: 'abc' })).toBe('abc');
	expect(youtubeKey({ youtube: 'abc', start: 90 })).toBe('abc@90');
});
