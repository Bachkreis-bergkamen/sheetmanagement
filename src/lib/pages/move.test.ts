import { expect, it } from 'vitest';
import { moved } from './move.ts';

it('puts an entry at the place of another, in both directions', () => {
	expect(moved(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
	expect(moved(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
	expect(moved(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
});
