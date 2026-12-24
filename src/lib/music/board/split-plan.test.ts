import { describe, expect, it } from 'vitest';
import { cutsOf, cyclePage, hueOf, pageOwners } from './split-plan.ts';

const two = [
	{ part: 'Flöte 1', pages: '1-2' },
	{ part: 'Flöte 2', pages: '3' }
];

describe('pageOwners', () => {
	it('says which part each page goes to, -1 for none', () => {
		expect(pageOwners(two, 4)).toEqual([0, 0, 1, -1]);
	});

	it('leaves the pages of a field that cannot be read with no part', () => {
		expect(pageOwners([{ part: 'Flöte 1', pages: 'eins' }, two[1]], 3)).toEqual([-1, -1, 1]);
	});
});

describe('cyclePage', () => {
	it('gives a page to the next part, after the last to none, then to the first again', () => {
		expect(cyclePage(two, 3, 1)).toEqual(['1', '2-3']);
		expect(cyclePage(two, 3, 2)).toEqual(['1-2', '']);
		expect(cyclePage([two[0], { part: 'Flöte 2', pages: '' }], 3, 2)).toEqual(['1-3', '']);
	});
});

describe('cutsOf', () => {
	it('is what to cut, names trimmed and pages counted from 0', () => {
		expect(cutsOf([{ part: ' Flöte 1 ', pages: '1-2' }, two[1]], 3)).toEqual([
			{ part: 'Flöte 1', pages: [0, 1] },
			{ part: 'Flöte 2', pages: [2] }
		]);
	});

	it('refuses a part without a name or without pages of the file', () => {
		expect(cutsOf([{ part: ' ', pages: '1' }, two[1]], 3)).toBe('incomplete');
		expect(cutsOf([two[0], { part: 'Flöte 2', pages: '' }], 3)).toBe('incomplete');
		expect(cutsOf(two, 2)).toBe('incomplete');
	});

	it('refuses two cuts for one part, however it is written', () => {
		expect(cutsOf([two[0], { part: 'flöte 1 ', pages: '3' }], 3)).toBe('samePart');
	});
});

it('colours the parts apart and starts over after the sixth', () => {
	expect(new Set([0, 1, 2, 3, 4, 5].map(hueOf)).size).toBe(6);
	expect(hueOf(6)).toBe(hueOf(0));
	expect(hueOf(-1)).toBe(0);
});
