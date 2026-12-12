import { describe, expect, it } from 'vitest';
import { across, boxesFor, pageUnder, pointOn, strokeWidthFor } from './sheet-boxes.ts';

const size = { width: 1000, height: 700 };
const two = boxesFor(
	[
		{ number: 3, share: 0.4 },
		{ number: 4, share: 0.6 }
	],
	size
);
const rect = { left: 100, top: 50, width: 500, height: 350 };

describe('boxesFor', () => {
	it('lays the pages side by side, each at its share of the width', () => {
		expect(two).toEqual([
			{ number: 3, x: 0, width: 400, height: 700 },
			{ number: 4, x: 400, width: 600, height: 700 }
		]);
	});

	it('has nothing before the sheet has a size', () => {
		expect(boxesFor([{ number: 1, share: 1 }], null)).toEqual([]);
	});
});

describe('across', () => {
	it('gives a box as percentages of the sheet', () => {
		expect(across(two[1], 1000)).toEqual({ left: '40%', width: '60%' });
	});
});

describe('pointOn', () => {
	it('measures within the page, not the sheet', () => {
		// The sheet's middle is 0.5 across; the second page starts at 0.4 and is 0.6 wide.
		const [x, y] = pointOn(rect, { x: 350, y: 225 }, two, 1000, 4);
		expect(x).toBeCloseTo(1 / 6);
		expect(y).toBe(0.5);
		expect(pointOn(rect, { x: 350, y: 225 }, two, 1000, 3)).toEqual([1, 0.5]);
	});

	it('keeps a point past the edge on the page', () => {
		expect(pointOn(rect, { x: 0, y: 1000 }, two, 1000, 3)).toEqual([0, 1]);
	});

	it('takes the whole sheet as the page when there is no box for it', () => {
		expect(pointOn(rect, { x: 225, y: 50 }, [], undefined, 1)).toEqual([0.25, 0]);
	});
});

describe('pageUnder', () => {
	it('finds the page under the point', () => {
		expect(pageUnder(rect, 150, two, 1000, 1)).toBe(3);
		expect(pageUnder(rect, 400, two, 1000, 1)).toBe(4);
	});

	it('gives the last page past the right edge, and the fallback without pages', () => {
		expect(pageUnder(rect, 900, two, 1000, 1)).toBe(4);
		expect(pageUnder(rect, 150, [], undefined, 7)).toBe(7);
	});
});

describe('strokeWidthFor', () => {
	it('follows the width of one page, never under 1.5', () => {
		expect(strokeWidthFor(two)).toBe(1.5);
		expect(strokeWidthFor([{ number: 1, x: 0, width: 1000, height: 700 }])).toBeCloseTo(3.2);
		expect(strokeWidthFor([])).toBeCloseTo(1.92);
	});
});
