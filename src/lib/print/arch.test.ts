import { describe, expect, it } from 'vitest';
import { arch, fitSize, titleLines } from './arch.ts';

describe('titleLines', () => {
	it('keeps a short title on one line and its number with it', () => {
		expect(titleLines('Galakonzert')).toEqual(['Galakonzert']);
		expect(titleLines('2. Konzert')).toEqual(['2.\u00a0Konzert']);
	});

	it('breaks a long title into two lines of about the same length', () => {
		expect(titleLines('Weihnachtskonzert des Ehemaligenorchesters 2027')).toEqual(['Weihnachtskonzert des', 'Ehemaligenorchesters 2027']);
	});

	it('leaves one long word alone', () => {
		expect(titleLines('Weihnachtsoratoriumskonzert')).toHaveLength(1);
	});
});

describe('arch', () => {
	it('has an arc for each line and grows with them', () => {
		const one = arch(['Galakonzert']);
		const two = arch(['Galakonzert', 'Galakonzert']);
		expect(one.arcs).toHaveLength(1);
		expect(two.arcs).toHaveLength(2);
		expect(two.height).toBeGreaterThan(one.height);
	});

	it('makes long lines smaller, short ones no larger than the largest', () => {
		expect(arch(['Weihnachtsoratoriumskonzert']).size).toBeLessThan(arch(['Gala']).size);
		expect(fitSize(1720, 100)).toBe(50);
		expect(fitSize(10, 100)).toBe(211);
	});
});
