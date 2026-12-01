import { describe, expect, it } from 'vitest';
import { evenPages, parsePages, rangesText } from './page-ranges.ts';

describe('parsePages', () => {
	it('reads single pages and ranges, counting from 1', () => {
		expect(parsePages('1-2, 4', 4)).toEqual([0, 1, 3]);
		expect(parsePages('3–4', 4)).toEqual([2, 3]);
		expect(parsePages('1 - 2, 3 – 4', 4)).toEqual([0, 1, 2, 3]);
	});

	it('refuses pages outside the file, backwards ranges and other words', () => {
		expect(parsePages('1-5', 4)).toBeUndefined();
		expect(parsePages('3-2', 4)).toBeUndefined();
		expect(parsePages('Seite 1', 4)).toBeUndefined();
		expect(parsePages('', 4)).toBeUndefined();
	});
});

describe('evenPages', () => {
	it('shares the pages out, the first parts getting one more', () => {
		expect(evenPages(4, 2)).toEqual(['1-2', '3-4']);
		expect(evenPages(5, 2)).toEqual(['1-3', '4-5']);
		expect(evenPages(1, 2)).toEqual(['1', '']);
	});
});

describe('rangesText', () => {
	it('writes pages back as joined ranges, in order', () => {
		expect(rangesText([4, 0, 1, 2])).toBe('1-3, 5');
		expect(rangesText([2])).toBe('3');
		expect(rangesText([])).toBe('');
	});
});
