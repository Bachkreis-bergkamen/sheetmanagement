import { describe, expect, it } from 'vitest';
import type { Ink } from './scan-look.ts';
import { cutStaff, settledKeys, steadied, type StaffCut } from './part-cut.ts';
import { erased, stripOf } from './part-strip.ts';
import { bitsOf, staffSystems } from './staff-lines.ts';

const WIDTH = 1200;
const HEIGHT = 1000;
const GAP = 10;
const LEFT = 100;
const TOPS = [200, 320, 440, 560, 680];

/** A system of five staves with barlines through all of them, and whatever else is drawn on it. */
function score(draw: (box: (x: number, y: number, w: number, h: number) => void) => void = () => {}): Ink {
	const bits = new Uint8Array(WIDTH * HEIGHT);
	const box = (x: number, y: number, w: number, h: number) => {
		for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) bits[j * WIDTH + i] = 1;
	};
	for (const top of TOPS) {
		for (let line = 0; line < 5; line++) box(LEFT, top + line * GAP, 1000, 1);
		// A clef.
		box(LEFT + 8, top - 8, 18, 55);
	}
	for (const x of [LEFT, 400, 700, 1098]) box(x, TOPS[0], 2, TOPS[4] + 4 * GAP - TOPS[0]);
	// A bracket left of the system.
	box(LEFT - 14, TOPS[0], 7, 480);
	draw(box);
	const points = [...bits.keys()].filter((i) => bits[i]);
	return { width: WIDTH, height: HEIGHT, xs: Uint16Array.from(points, (i) => i % WIDTH), ys: Uint16Array.from(points, (i) => Math.floor(i / WIDTH)) };
}

function cut(ink: Ink, staff: number): StaffCut {
	const systems = staffSystems(ink);
	expect(systems.map((system) => system.length)).toEqual([5]);
	return cutStaff({ bits: bitsOf(ink), width: WIDTH, height: HEIGHT }, systems[0], staff);
}
/** Whether a point of the page came along with the staff itself. */
const has = ({ x, y, width, height, mask }: StaffCut, px: number, py: number) => px >= x && py >= y && px < x + width && py < y + height && !!mask[(py - y) * width + px - x];

describe('cutStaff', () => {
	it('takes the staff alone: no bracket, no barline running on to the neighbours', () => {
		const found = cut(score(), 2);
		expect(found.x).toBeGreaterThan(LEFT - 7);
		expect(has(found, 600, TOPS[2])).toBe(true);
		expect(has(found, 700, TOPS[2] + 15)).toBe(true);
		expect(found.y).toBeGreaterThan(TOPS[1] + 4 * GAP);
		expect(has(found, 700, TOPS[2] - 30)).toBe(false);
		expect(found.y + found.height).toBeLessThan(TOPS[3]);
		expect(found.bars.map((x) => Math.round((x + found.x) / 10))).toEqual([40, 70, 110]);
	});

	it('takes ledger notes that reach far towards the neighbour, and leaves the neighbour’s', () => {
		const ink = score((box) => {
			// Staff 2: a note far below, its stem up into the staff. Staff 3: one far above.
			box(500, TOPS[2] + 20, 2, 70);
			box(490, TOPS[2] + 84, 12, 9);
			box(800, TOPS[3] - 60, 2, 80);
			box(800, TOPS[3] - 64, 12, 9);
		});
		const found = cut(ink, 2);
		expect(has(found, 495, TOPS[2] + 88)).toBe(true);
		expect(has(found, 805, TOPS[3] - 60)).toBe(false);
		expect(has(cut(ink, 3), 805, TOPS[3] - 60)).toBe(true);
	});

	it('gives a dynamic to the staff it is nearer to, and offers it to the other', () => {
		const ink = score((box) => box(500, TOPS[2] + 50, 20, 16));
		expect(cut(ink, 2).loose).toMatchObject([{ kept: true, above: false }]);
		expect(cut(ink, 3).loose).toMatchObject([{ kept: false, above: false }]);
		expect(has(cut(ink, 2), 505, TOPS[2] + 55)).toBe(false);
	});

	it('brings rehearsal letters from above the top staff, not the top part’s dots', () => {
		const ink = score((box) => {
			box(700, TOPS[0] - 50, 24, 24);
			box(500, TOPS[0] - 14, 4, 4);
		});
		const found = cut(ink, 3);
		expect(found.loose).toMatchObject([{ kept: true, above: true, x: 700 }]);
		// They come close above the staff.
		const strip = stripOf(new Uint8Array(WIDTH * HEIGHT).fill(20), WIDTH, found);
		expect(strip.height).toBeLessThan(120);
		expect(strip.words[0].y).toBe(0);
	});

	it('keeps a letter in its box, offers the top part’s accents only', () => {
		const ink = score((box) => {
			for (const [x, y, w, h] of [[700, -60, 30, 2], [700, -32, 30, 2], [700, -60, 2, 30], [728, -60, 2, 30], [712, -52, 6, 14]]) box(x, TOPS[0] + y, w, h);
			for (const x of [300, 340, 380]) box(x, TOPS[0] - 26, 10, 11);
		});
		expect(cut(ink, 3).loose.filter((word) => word.above && word.kept)).toMatchObject([{ x: 700 }]);
	});

	it('takes no stems for barlines, even where all staves play together', () => {
		const ink = score((box) => {
			for (const top of TOPS) box(550, top, 2, 4 * GAP);
		});
		expect(cut(ink, 2).bars.map((x) => Math.round((x + cut(ink, 2).x) / 10))).toEqual([40, 70, 110]);
	});

	it('leaves percussion on a single line to itself', () => {
		const ink = score((box) => {
			box(LEFT, TOPS[1] + 80, 1000, 2);
			for (const x of [500, 530, 560]) box(x, TOPS[1] + 62, 12, 22);
		});
		const found = cut(ink, 1);
		expect(has(found, 505, TOPS[1] + 70)).toBe(false);
		expect(found.loose.filter((word) => word.kept)).toEqual([]);
	});

	it('tells the key from the first note', () => {
		const sharps = (box: (x: number, y: number, w: number, h: number) => void, top: number) => {
			box(LEFT + 36, top - 14, 8, 28);
			box(LEFT + 48, top + 1, 8, 28);
		};
		const note = (box: (x: number, y: number, w: number, h: number) => void, top: number) => {
			box(LEFT + 80, top + 22, 12, 9);
			box(LEFT + 91, top - 10, 2, 36);
		};
		const ink = score((box) => {
			sharps(box, TOPS[1]);
			note(box, TOPS[1]);
			note(box, TOPS[2]);
		});
		const keyed = cut(ink, 1);
		expect(keyed.x + keyed.key * GAP).toBeGreaterThan(LEFT + 55);
		expect(keyed.x + keyed.key * GAP).toBeLessThan(LEFT + 80);
		const plain = cut(ink, 2);
		expect(plain.x + plain.key * GAP).toBeLessThan(LEFT + 40);
	});
});

describe('steadied', () => {
	it('puts a stretch right that took the next line for the top one', () => {
		const ink = score();
		const staff = staffSystems(ink)[0][2];
		const slipped = { ...staff, tops: staff.tops.map((y, i) => (i === 9 || i === 10 ? y + GAP : y)), bottoms: staff.bottoms.map((y, i) => (i === 9 || i === 10 ? y + GAP : y)) };
		const { tops, bottoms } = steadied({ bits: bitsOf(ink), width: WIDTH, height: HEIGHT }, slipped);
		for (const y of tops) expect(Math.abs(y - TOPS[2])).toBeLessThan(GAP * 0.15);
		for (const y of bottoms) expect(Math.abs(y - TOPS[2] - 4 * GAP)).toBeLessThan(GAP * 0.15);
	});
});

describe('erased', () => {
	it('wipes a box and leaves the rest and the strip itself alone', () => {
		const found = cut(score(), 2);
		const strip = stripOf(new Uint8Array(WIDTH * HEIGHT), WIDTH, found);
		const inked = ({ staff }: typeof strip, from: number, to: number) => staff.greys.some((grey, i) => grey < 200 && i % staff.width >= from && i % staff.width < to);
		const wiped = erased(strip, { x: 600, y: 0, width: 40, height: strip.height });
		expect(inked(wiped, 600, 640)).toBe(false);
		expect(inked(wiped, 500, 600)).toBe(true);
		expect(inked(strip, 600, 640)).toBe(true);
	});
});

describe('settledKeys', () => {
	it('puts a line right that stands alone, and keeps a change that stays', () => {
		expect(settledKeys([5.6, 5.6, 3.5, 5.7])).toEqual([5.6, 5.6, 5.6, 5.6]);
		expect(settledKeys([5.6, 5.6, 7.5, 7.5])).toEqual([5.6, 5.6, 7.5, 7.5]);
	});
	it('would rather leave the key out than repeat a note', () => {
		expect(settledKeys([3.5, 5.6])).toEqual([3.5, 3.5]);
	});
});
