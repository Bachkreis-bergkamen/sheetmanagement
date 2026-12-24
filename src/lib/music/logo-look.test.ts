import { describe, expect, it } from 'vitest';
import { logoLook } from './logo-look.ts';

const SIZE = 8;
/** A picture from one grey value and opacity per pixel. */
function picture(at: (x: number, y: number) => [shade: number, alpha: number]) {
	const pixels: number[] = [];
	for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
		const [shade, alpha] = at(x, y);
		pixels.push(shade, shade, shade, alpha);
	}
	return pixels;
}
const inside = (x: number, y: number) => x > 1 && x < 6 && y > 1 && y < 6;

describe('logoLook', () => {
	it('tells a dark wordmark from a light one', () => {
		expect(logoLook(picture((x, y) => [10, inside(x, y) ? 255 : 0]), SIZE)).toBe('dark');
		expect(logoLook(picture((x, y) => [240, inside(x, y) ? 255 : 0]), SIZE)).toBe('light');
	});

	it('knows a plain background of its own', () => {
		expect(logoLook(picture((x, y) => [inside(x, y) ? 255 : 0, 255]), SIZE)).toBe('on-dark');
		expect(logoLook(picture((x, y) => [inside(x, y) ? 0 : 255, 255]), SIZE)).toBe('on-light');
	});

	it('takes a picture with a lively edge for a photo', () => {
		expect(logoLook(picture((x, y) => [(x + y) % 2 ? 255 : 0, 255]), SIZE)).toBe('photo');
	});

	it('calls an empty picture light', () => {
		expect(logoLook(picture(() => [0, 0]), SIZE)).toBe('light');
	});
});
