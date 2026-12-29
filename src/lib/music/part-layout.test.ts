import { describe, expect, it } from 'vitest';
import { layout, PAGE, type LineIn, type Piece } from './part-layout.ts';

/** A score's line: staves 4 × `gap` high, a bar every 400 pixels. */
const line = (gap = 20, rows: [number, number] = [0, 200]): LineIn => ({ width: 2800, gap, key: 5, bars: [400, 800, 1200, 1600, 2000, 2400, 2795], rows: () => rows });
const pieces = (pages: ReturnType<typeof layout>) => pages.flat().filter((each): each is Piece => 'line' in each);

describe('layout', () => {
	it('keeps lines whole whose staves are large enough', () => {
		expect(pieces(layout([line(24)], { larger: true }))).toHaveLength(1);
	});

	it('cuts small ones at a barline, with clef and key again', () => {
		const [first, second] = pieces(layout([line(13)], { larger: true }));
		expect(first.key).toBe(0);
		expect(first.to).toBeGreaterThan(first.from);
		// Nothing is lost between the two: they overlap at the barline.
		expect(second.from).toBeLessThan(first.to);
		expect([1200, 1600]).toContain(Math.round(second.from + 13 * 0.25));
		expect(second.key).toBe(65);
		expect(second.to).toBe(2800);
		expect(pieces(layout([line(13)], { larger: false }))).toHaveLength(1);
	});

	it('never leaves the page, and starts a new one in time', () => {
		const pages = layout(Array.from({ length: 30 }, () => line()), { larger: true });
		expect(pages.length).toBeGreaterThan(1);
		for (const each of pieces(pages)) {
			expect(each.y + (each.bottom - each.top) * each.scale).toBeLessThanOrEqual(PAGE.height - PAGE.bottom);
			expect(each.x + (each.to - each.from + each.key) * each.scale).toBeLessThanOrEqual(PAGE.width - PAGE.margin + 0.01);
		}
	});

	it('makes one rest of several in a row', () => {
		const placed = layout([line(), { rest: 5 }, { rest: 7 }, line(), { rest: 2 }], { larger: true }).flat();
		expect(placed.flatMap((each) => ('rest' in each ? [each.rest] : []))).toEqual([12, 2]);
		expect(new Set(placed.flatMap((each) => ('line' in each ? [each.line] : [])))).toEqual(new Set([0, 3]));
	});
});
