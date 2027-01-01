import { describe, expect, it } from 'vitest';
import type { StaffShape } from './staff-lines.ts';
import { choices, mended } from './staff-choice.ts';

const staves = (n: number) => Array.from({ length: n }, () => ({}) as StaffShape);

describe('choices', () => {
	it('takes the tapped staff in every full system', () => {
		expect(choices([14, 14, 14], new Map([[0, 3]]))).toEqual([3, 3, 3].map((staff) => ({ staff, sure: true })));
	});

	it('asks to look where staves are left out, counting strings from the bottom', () => {
		expect(choices([14, 9, 14], new Map([[0, 12]]))[1]).toEqual({ staff: 7, sure: false });
		expect(choices([14, 9], new Map([[0, 1]]))[1]).toEqual({ staff: 1, sure: false });
	});

	it('goes by what was tapped in a system of the same size, but still asks', () => {
		const found = choices([14, 9, 14, 9], new Map<number, number | null>([[0, 3], [1, 2]]));
		expect(found[1]).toEqual({ staff: 2, sure: true });
		expect(found[3]).toEqual({ staff: 2, sure: false });
	});

	it('takes a rest over as a suggestion only', () => {
		const found = choices([14, 9, 9], new Map<number, number | null>([[0, 5], [1, null]]));
		expect(found[1]).toEqual({ staff: null, sure: true });
		expect(found[2]).toEqual({ staff: null, sure: false });
	});

	it('goes on after a rest in a full system', () => {
		expect(choices([12, 12, 12], new Map<number, number | null>([[0, 11], [1, null]]))[2]).toEqual({ staff: 11, sure: true });
	});

	it('suggests nothing before the first tap', () => {
		expect(choices([14], new Map())).toEqual([{ staff: undefined, sure: false }]);
	});
});

describe('mended', () => {
	const sizes = (pages: StaffShape[][][]) => pages.map((systems) => systems.map((system) => system.length));

	it('puts a system together that came apart', () => {
		expect(sizes(mended([[staves(14)], [staves(5), staves(9)], [staves(14)]]))).toEqual([[14], [14], [14]]);
	});

	it('takes a page without any line at the left as one system', () => {
		expect(sizes(mended([Array.from({ length: 12 }, () => staves(1))]))).toEqual([[12]]);
	});

	it('puts a full page together when a percussion line more or less was found', () => {
		expect(sizes(mended([[staves(21)], [staves(6), staves(16)], [staves(21)]]))).toEqual([[21], [22], [21]]);
	});

	it('leaves smaller systems as they are', () => {
		expect(sizes(mended([[staves(14)], [staves(9), staves(9)]]))).toEqual([[14], [9, 9]]);
	});
});
