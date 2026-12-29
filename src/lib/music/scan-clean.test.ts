import { describe, expect, it } from 'vitest';
import { cleanScan, greyOf, pictureOf, type CleanPage } from './scan-clean.ts';

const WIDTH = 1200;
const HEIGHT = 900;
/** Between staff lines, as at 300 dots per inch. */
const GAP = 23;

/** A black and white scan with two staves; `ink` says how black print came out, 1 is solid. */
function scan(ink = 1) {
	const grey = new Uint8Array(WIDTH * HEIGHT).fill(255);
	let seed = 11;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const area = (left: number, top: number, width: number, height: number, share = ink) => {
		for (let y = top; y < top + height; y++) for (let x = left; x < left + width; x++) if (random() < share) grey[y * WIDTH + x] = 0;
	};
	const round = (x: number, y: number, rx: number, ry: number, share = ink, inside = 0) => {
		for (let v = -ry; v <= ry; v++)
			for (let u = -rx; u <= rx; u++) {
				const far = (u / rx) ** 2 + (v / ry) ** 2;
				if (far <= 1 && far >= inside && random() < share) grey[(y + v) * WIDTH + x + u] = 0;
			}
	};
	for (const top of [200, 550]) for (let line = 0; line < 5; line++) area(100, top + line * GAP, 1000, 3);
	return { grey, area, round, random };
}

const black = ({ width, bits }: CleanPage, x: number, y: number) => !((bits[y * Math.ceil(width / 8) + (x >> 3)] >> (7 - (x & 7))) & 1);
/** How much of a patch is black, 0 to 1. */
function share(page: CleanPage, left: number, top: number, width: number, height: number) {
	let count = 0;
	for (let y = top; y < top + height; y++) for (let x = left; x < left + width; x++) if (black(page, x, y)) count++;
	return count / (width * height);
}
const clean = (grey: Uint8Array) => cleanScan(grey, WIDTH, HEIGHT);

describe('cleaning a scan', () => {
	it('keeps everything that is music: lines, notes, dots, hollow notes', () => {
		const { grey, area, round } = scan();
		round(300, 212, 14, 10); // a note
		area(312, 140, 3, 72); // its stem
		round(300, 250, 4, 4); // a staccato dot
		round(335, 212, 4, 4); // a dot that makes it longer
		round(500, 212, 14, 10, 1, 0.45); // a half note
		const page = clean(grey);
		expect(share(page, 110, 200, 180, 3)).toBe(1);
		expect(share(page, 294, 206, 12, 12)).toBeGreaterThan(0.95);
		expect(share(page, 298, 248, 5, 5)).toBe(1);
		expect(share(page, 333, 210, 5, 5)).toBe(1);
		expect(share(page, 497, 210, 7, 5)).toBe(0);
		expect(page.dirty).toBe(false);
	});

	it('fills print that came out grainy, and keeps it when it is pale', () => {
		const { grey, area, round } = scan(0.6);
		round(300, 212, 14, 10);
		round(500, 212, 14, 10, 0.4);
		// Beams and more notes, as on a real page.
		for (let x = 150; x < 1000; x += 60) area(x, 560, 45, 11);
		const page = clean(grey);
		expect(page.dirty).toBe(true);
		expect(share(page, 294, 206, 12, 12)).toBeGreaterThan(0.9);
		expect(share(page, 494, 206, 12, 12)).toBeGreaterThan(0.5);
		expect(share(page, 110, 200, 180, 3)).toBeGreaterThan(0.85);
		// What was cleaned once is clean.
		expect(clean(pixels(page)).dirty).toBe(false);
	});

	it('takes specks, a grey patch and the edge of the copier away', () => {
		const { grey, area, random } = scan();
		for (let i = 0; i < 500; i++) grey[Math.floor(random() * 60 + 400) * WIDTH + Math.floor(random() * 1200)] = 0;
		area(130, 700, 220, 120, 0.3);
		area(20, 8, 1100, 18, 0.95);
		const page = clean(grey);
		expect(share(page, 0, 400, 1200, 60)).toBeLessThan(0.002);
		expect(share(page, 130, 700, 220, 120)).toBeLessThan(0.02);
		expect(share(page, 0, 0, 1200, 40)).toBeLessThan(0.002);
		expect(page.dirty).toBe(true);
	});

	it.each([0.06, 0.12, 0.25])('takes the grain off paper that is strewn with dots all over (%f)', (dots) => {
		const { grey, area, round, random } = scan();
		round(300, 212, 14, 10);
		round(335, 212, 5, 5);
		area(312, 140, 3, 72);
		for (let i = 0; i < grey.length; i++) if (random() < dots) grey[i] = 0;
		const page = clean(grey);
		expect(page.dirty).toBe(true);
		expect(share(page, 0, 0, 90, HEIGHT)).toBeLessThan(0.001);
		expect(share(page, 0, 330, WIDTH, 200)).toBeLessThan(0.001);
		expect(share(page, 400, 206, 600, 12)).toBeLessThan(0.03);
		expect(share(page, 110, 200, 180, 3)).toBeGreaterThan(0.95);
		expect(share(page, 294, 206, 12, 12)).toBeGreaterThan(0.95);
		expect(share(page, 333, 210, 5, 5)).toBeGreaterThan(0.9);
	});

	it('finds a staff line one pixel thin in the grain', () => {
		const { grey, area, random } = scan();
		area(100, 420, 1000, 1);
		for (let i = 0; i < grey.length; i++) if (random() < 0.1) grey[i] = 0;
		// Whatever of its thickness is kept: a column without any ink there is a gap.
		const page = clean(grey);
		let gaps = 0;
		for (let x = 130; x < 1070; x++) if (![-1, 0, 1].some((down) => black(page, x, 420 + down))) gaps++;
		expect(gaps).toBeLessThan(20);
	});

	it('takes the shade off grey paper and keeps soft, pale lines whole', () => {
		const grey = new Uint8Array(WIDTH * HEIGHT);
		for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) grey[y * WIDTH + x] = 235 - (x * 60) / WIDTH;
		for (let line = 0; line < 5; line++) for (let x = 100; x < 1100; x++) for (const [down, dark] of [[0, 45], [1, 90], [2, 90], [3, 45]]) grey[(200 + line * GAP + down) * WIDTH + x] -= dark;
		const page = clean(grey);
		expect(share(page, 110, 201, 980, 2)).toBeGreaterThan(0.98);
		expect(share(page, 0, 400, WIDTH, 400)).toBe(0);
		expect(page.dirty).toBe(true);
	});
});

/** The cleaned page as a scan again. */
const pixels = (page: CleanPage) => Uint8Array.from({ length: page.width * page.height }, (_, i) => (black(page, i % page.width, Math.floor(i / page.width)) ? 0 : 255));

describe('the pixels around it', () => {
	it('leaves a page in colour alone', () => {
		const rgba = new Uint8ClampedArray(400).fill(255);
		expect(greyOf(rgba)).toEqual(new Uint8Array(100).fill(255));
		for (let i = 0; i < 40; i += 4) rgba[i] = 0;
		expect(greyOf(rgba)).toBeNull();
	});

	it('draws a page smaller, with thin lines as grey', () => {
		const picture = pictureOf({ width: 16, height: 4, bits: new Uint8Array([255, 255, 0, 0, 255, 255, 255, 255]) }, 8);
		expect([picture.width, picture.height]).toEqual([8, 2]);
		expect([picture.rgba[0], picture.rgba[8 * 4]]).toEqual([128, 255]);
	});
});
