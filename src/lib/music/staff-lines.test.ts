import { describe, expect, it } from 'vitest';
import type { Ink } from './scan-look.ts';
import { musicLines } from './staff-lines.ts';

const WIDTH = 1200;
const HEIGHT = 1700;

/** A page with staves at these heights: clefs, barlines and noteheads on them, crooked and dusty if asked. */
function page({ tops = [200, 400, 600], gap = 9, left = 100, right = 1100, joined = [] as [number, number][], angle = 0, dust = 0, broken = 0 } = {}): Ink {
	const points = new Set<number>();
	let seed = 7;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const slope = Math.tan((angle * Math.PI) / 180);
	const dot = (x: number, y: number) => {
		const row = Math.round(y + (x - WIDTH / 2) * slope);
		if (row >= 0 && row < HEIGHT) points.add(row * WIDTH + x);
	};
	const box = (x: number, y: number, w: number, h: number) => {
		for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) dot(x + i, y + j);
	};
	for (const top of tops) {
		for (let line = 0; line < 5; line++) for (let x = left; x < right; x++) if (random() >= broken) dot(x, top + line * gap);
		box(left + gap, top - gap, gap * 2, gap * 6);
		for (let x = left + 250; x < right; x += 250) box(x, top, 2, gap * 4);
		// Eighths under beams, as wide as a strip.
		for (let x = left + 100; x < right - 100; x += 90) {
			box(x, top + gap, gap, gap);
			box(x, top - 2 * gap, 60, 5);
		}
	}
	for (const [from, to] of joined) box(left, from, 3, to - from);
	for (let i = 0; i < dust; i++) dot(Math.floor(random() * WIDTH), Math.floor(random() * HEIGHT));
	const sorted = [...points].sort((a, b) => a - b);
	return { width: WIDTH, height: HEIGHT, xs: Uint16Array.from(sorted, (i) => i % WIDTH), ys: Uint16Array.from(sorted, (i) => Math.floor(i / WIDTH)) };
}

const middles = (ink: Ink) => musicLines(ink).map((line) => Math.round(((line.y0 + line.y1) / 2) * HEIGHT));

describe('musicLines', () => {
	it('finds each staff of a part, from after its clef to its end', () => {
		const lines = musicLines(page());
		expect(lines).toHaveLength(3);
		expect(lines[0].x0 * WIDTH).toBeCloseTo(145, -1);
		expect(lines[0].x1 * WIDTH).toBeCloseTo(1100, -1);
		expect(lines[0].y0 * HEIGHT).toBeLessThan(200);
		expect(lines[0].y1 * HEIGHT).toBeGreaterThan(236);
		expect(lines[0].y1).toBeLessThan(lines[1].y0);
	});

	it.each([
		{ name: 'crooked by a degree', given: { angle: 1 } },
		{ name: 'crooked the other way', given: { angle: -1.5 } },
		{ name: 'dusty', given: { dust: 8000 } },
		{ name: 'pale, with gaps in the lines', given: { broken: 0.2 } },
		{ name: 'small print', given: { gap: 5 } }
	])('reads a scan that is $name', ({ given }) => {
		const found = middles(page(given));
		expect(found).toHaveLength(3);
		found.forEach((middle, i) => expect(Math.abs(middle - (200 + 200 * i + 2 * (given.gap ?? 9)))).toBeLessThan(12));
	});

	it('takes the staves of a score joined at the left as one line', () => {
		const tops = [200, 290, 380, 700, 790, 880];
		const lines = musicLines(page({ tops, joined: [[200, 416], [700, 916]] }));
		expect(lines).toHaveLength(2);
		expect(lines[0].y1 * HEIGHT).toBeGreaterThan(416);
		expect(lines[1].y0 * HEIGHT).toBeLessThan(700);
	});

	it('finds a short last line', () => {
		expect(musicLines(page({ tops: [300], right: 450 }))).toHaveLength(1);
	});

	it('takes no staff far wider than the others, as single percussion lines can look', () => {
		const [staves, wide] = [page(), page({ tops: [900], gap: 30 })];
		const both = { ...staves, xs: Uint16Array.from([...staves.xs, ...wide.xs]), ys: Uint16Array.from([...staves.ys, ...wide.ys]) };
		expect(musicLines(both)).toHaveLength(3);
	});

	it('finds nothing on a cover or an empty page', () => {
		expect(musicLines(page({ tops: [] }))).toEqual([]);
		expect(musicLines(page({ tops: [], dust: 20_000 }))).toEqual([]);
	});
});
