import { expect, it } from 'vitest';
import { pictureName } from './picture-file.ts';

it.each([
	['Sommerkonzert 2027', 'Sommerkonzert-2027.png'],
	['„Frühling & Töne“', 'Frühling-Töne.png']
])('names the picture of %s after it', (title, name) => {
	expect(pictureName(title)).toBe(name);
});
