import { describe, expect, it } from 'vitest';
import { contentBox, inkOf, inkWithin, lookAt, placer, type Turn } from './scan-look.ts';

const WIDTH = 900;
const HEIGHT = 1270;

/** A page of music as a scanner sees it: staves with clefs, notes and barlines, turned and with dust on it. */
function page({ turn = 0 as Turn, angle = 0, staves = 10, left = 80, right = 820, dust = 0, border = 0, thin = 1 } = {}) {
	const [w, h] = turn % 180 ? [HEIGHT, WIDTH] : [WIDTH, HEIGHT];
	const rgba = new Uint8ClampedArray(w * h * 4).fill(238);
	const put = (x: number, y: number, grey = 40) => {
		const [px, py] = [Math.round(x), Math.round(y)];
		if (px < 0 || py < 0 || px >= w || py >= h) return;
		rgba.fill(grey, (py * w + px) * 4, (py * w + px) * 4 + 3);
	};
	const place = placer(WIDTH, HEIGHT, turn, angle);
	const dark = (x: number, y: number) => put(...place(x, y));
	let seed = 7;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	for (let staff = 0; staff < staves; staff++) {
		const top = 130 + staff * 110;
		for (let line = 0; line < 5; line++) for (let x = left; x < right; x += 0.5) for (let t = 0; t < thin; t++) dark(x, top + line * 9 + t);
		// The clef: the darkest thing on a staff, at its left.
		for (let i = 0; i < 900; i++) dark(left + 6 + random() * 22, top - 8 + random() * 52);
		for (let bar = 1; bar <= 4; bar++) for (let y = 0; y < 36; y += 0.5) dark(left + (bar * (right - left)) / 4 - 1, top + y);
		for (let note = 0; note < 14; note++) {
			const x = left + 50 + random() * (right - left - 70);
			const y = top + random() * 36;
			for (let i = 0; i < 70; i++) dark(x + random() * 9, y + random() * 7);
			for (let stem = 0; stem < 28; stem += 0.5) dark(x + 9, y - stem);
		}
	}
	for (let i = 0; i < dust; i++) put(random() * w, random() * h);
	for (let y = 0; y < h; y++) for (let x = 0; x < border; x++) put(x, y, 5);
	return inkOf(rgba, w, h);
}

describe('how a page lies', () => {
	it('leaves a straight page alone', () => {
		expect(lookAt(page())).toEqual({ turn: 0, angle: 0, staves: true });
	});

	it.each([-4.3, -1.2, -0.4, 0.5, 2, 5.5])('finds a page %f degrees crooked', (angle) => {
		const look = lookAt(page({ angle, dust: 1500 }));
		expect(look).toMatchObject({ turn: 0, staves: true });
		// Turned back the same way.
		expect(look.angle).toBeGreaterThan(-angle - 0.11);
		expect(look.angle).toBeLessThan(-angle + 0.11);
	});

	it.each([
		[90, 270],
		[270, 90]
	] as const)('puts a page turned by %i degrees upright, and level', (turn, back) => {
		const look = lookAt(page({ turn, angle: 1.5 }));
		expect(look.turn).toBe(back);
		expect(look.angle).toBeCloseTo(-1.5, 0);
	});

	it('sees the lines past the black edge of a scan', () => {
		const look = lookAt(page({ angle: 1, border: 45 }));
		expect(look.staves).toBe(true);
		expect(Math.abs(look.angle + 1)).toBeLessThan(0.11);
	});

	it('works on a page with one or two staves', () => {
		expect(Math.abs(lookAt(page({ angle: 2, staves: 1 })).angle + 2)).toBeLessThan(0.16);
	});

	it('has nothing to say about an empty page, dust or a photo', () => {
		const none = { turn: 0, angle: 0, staves: false };
		expect(lookAt(page({ staves: 0 }))).toEqual(none);
		expect(lookAt(page({ staves: 0, dust: 6000 }))).toEqual(none);
		const dark = new Uint8ClampedArray(300 * 300 * 4).map((_, i) => (i * 7919) % 256);
		expect(lookAt(inkOf(dark, 300, 300))).toEqual(none);
	});
});

describe('where the music is', () => {
	it('finds its edges, whatever dust lies around it', () => {
		const box = contentBox(page({ left: 200, dust: 300 }), 0, 0)!;
		expect(box.left).toBeCloseTo(200 / WIDTH, 1);
		expect(box.right).toBeCloseTo(820 / WIDTH, 1);
		expect(box.top).toBeGreaterThan(0.05);
		expect(box.bottom).toBeLessThan(0.97);
	});

	it('goes by the page as it will be turned', () => {
		const straight = contentBox(page(), 0, 0)!;
		const turned = contentBox(page({ turn: 90 }), 270, 0)!;
		for (const side of ['left', 'top', 'right', 'bottom'] as const) expect(Math.abs(turned[side] - straight[side])).toBeLessThan(0.02);
	});

	it('is nowhere on an empty page', () => {
		expect(contentBox(page({ staves: 0 }), 0, 0)).toBeNull();
	});
});

describe('looking only inside a frame', () => {
	it('finds the staves that something dark beside them hid', () => {
		const ink = page({ angle: 2, right: 560 });
		// Half of a black table beside the paper, more than the edge that is taken off by itself.
		const xs: number[] = [...ink.xs];
		const ys: number[] = [...ink.ys];
		for (let y = 0; y < HEIGHT; y++)
			for (let x = 600 + Math.round(y / 8); x < WIDTH; x++) {
				xs.push(x);
				ys.push(y);
			}
		const dark = { ...ink, xs: Uint16Array.from(xs), ys: Uint16Array.from(ys) };
		expect(lookAt(dark).staves).toBe(false);
		const look = lookAt(inkWithin(dark, 0, 0, { left: 0, top: 0, right: 0.66, bottom: 1 }));
		expect(look).toMatchObject({ turn: 0, staves: true });
		expect(Math.abs(look.angle + 2)).toBeLessThan(0.1);
	});
});
