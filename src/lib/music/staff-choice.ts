import type { StaffShape } from './staff-lines.ts';

/**
 * Which staff of each system is the wanted instrument's. A person taps it once; the others follow
 * from that. Scores leave out the staves of instruments that rest, so where a system has fewer
 * staves than the full score, the suggestion is only a suggestion and is marked to be looked at.
 */

/** The staff's place in its system from 0, or null: the instrument has no staff there and rests. */
export type Pick = number | null;

export interface Choice {
	/** Undefined: nothing tapped yet to go by. */
	staff: Pick | undefined;
	/** Tapped, or as sure as can be: a system with all staves of the score. */
	sure: boolean;
}

/** `sizes`: how many staves each system has, through the whole score; `picks`: what was tapped, by the system's number. */
export function choices(sizes: number[], picks: ReadonlyMap<number, Pick>): Choice[] {
	const full = Math.max(0, ...sizes);
	const tapped = [...picks.keys()].sort((a, b) => a - b);
	return sizes.map((size, i): Choice => {
		if (picks.has(i)) return { staff: picks.get(i)!, sure: true };
		// The nearest one before it, else after it, first of the same size.
		const near = [...tapped].sort((a, b) => Number(a > i) - Number(b > i) || Math.abs(a - i) - Math.abs(b - i));
		// A rest in one full system says nothing about the next, which has the instrument's staff.
		const like = near.find((each) => sizes[each] === size && (size < full || picks.get(each) !== null));
		if (like !== undefined) return { staff: picks.get(like)!, sure: size === full };
		const from = near.find((each) => picks.get(each) !== null);
		if (from === undefined) return { staff: undefined, sure: false };
		const staff = picks.get(from)!;
		// Strings stand at the bottom and are hardly ever left out, winds at the top.
		const guess = staff < sizes[from] / 2 ? staff : size - (sizes[from] - staff);
		return { staff: Math.max(0, Math.min(size - 1, guess)), sure: false };
	});
}

/**
 * Systems whose line at the left is too pale come apart into pieces. Neighbours on a page that
 * together have as many staves as the score's usual system are one.
 */
export function mended(pages: StaffShape[][][]): StaffShape[][][] {
	const counts = new Map<number, number>();
	for (const system of pages.flat()) if (system.length > 2) counts.set(system.length, (counts.get(system.length) ?? 0) + 1);
	const usual = [...counts].sort((a, b) => b[1] * b[0] - a[1] * a[0])[0]?.[0];
	return pages.map((systems) => {
		// No line found at all: all of a page's staves are one system, if there are many.
		if (systems.length > 3 && systems.every((system) => system.length === 1)) return [systems.flat()];
		if (!usual) return systems;
		// Percussion on one line is found as a staff or not, so a full page may have a few more or less.
		if (systems.length > 1 && usual >= 12 && Math.abs(systems.flat().length - usual) <= 2) return [systems.flat()];
		const whole: StaffShape[][] = [];
		for (let i = 0; i < systems.length; i++) {
			let joined = systems[i];
			let to = i;
			while (joined.length < usual && to + 1 < systems.length) joined = [...joined, ...systems[++to]];
			if (joined.length === usual) {
				whole.push(joined);
				i = to;
			} else whole.push(systems[i]);
		}
		return whole;
	});
}
