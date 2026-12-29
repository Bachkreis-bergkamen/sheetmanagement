import { expect, it } from 'vitest';
import { firstPictures } from './assistant-pictures.ts';

it('puts as many pictures into one answer as fit, and always one', () => {
	const first = (sizes: number[]) => firstPictures(sizes, (size) => size).length;
	expect(first([])).toBe(0);
	expect(first([900_000, 10])).toBe(1);
	expect(first([300_000, 300_000, 1])).toBe(2);
	expect(first(Array(20).fill(1000))).toBe(8);
});
