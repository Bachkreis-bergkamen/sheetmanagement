import { describe, expect, it } from 'vitest';
import { balance, wrap } from './lines.ts';

const measure = (line: string) => line.length;

describe('wrap', () => {
	it('fills each line as far as it goes', () => {
		expect(wrap('Musik von Bach und Grieg', 14, measure)).toEqual(['Musik von Bach', 'und Grieg']);
	});

	it('keeps a word whole that is wider than the line, and what a no-break space joins', () => {
		expect(wrap('Weihnachtskonzert im Dom', 6, measure)).toEqual(['Weihnachtskonzert', 'im Dom']);
		expect(wrap('Karten 7\u00a0€', 7, measure)).toEqual(['Karten', '7\u00a0€']);
	});
});

describe('balance', () => {
	it('leaves no single word over for the last line', () => {
		expect(wrap('Beethoven, Grieg, Mozart, Bach', 26, measure)).toEqual(['Beethoven, Grieg, Mozart,', 'Bach']);
		expect(balance('Beethoven, Grieg, Mozart, Bach', measure, 26)).toEqual(['Beethoven, Grieg,', 'Mozart, Bach']);
	});

	it('leaves alone what fits on one line, and nothing for no text', () => {
		expect(balance('Bach', measure, 26)).toEqual(['Bach']);
		expect(balance('', measure, 26)).toEqual([]);
	});
});
