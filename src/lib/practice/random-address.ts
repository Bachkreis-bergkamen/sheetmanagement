/**
 * The addresses of the random mode ("Zufallsstück"): the practice viewer with the seed that
 * shuffles the archive (#lib/music/random-parts.ts). On their own, so pages that only link to the
 * mode don't load what matches parts.
 */

/** Seeds are whole numbers below this. */
const SEEDS = 1_000_000;

export const newSeed = (random: () => number = Math.random) => Math.floor(random() * SEEDS);

/** The seed in an address ("?zufall=123"); null when there is none, or it isn't one. */
function readSeed(value: string | null): number | null {
	return value && /^\d{1,6}$/.test(value) ? Number(value) : null;
}

/** Where the mode starts, with a shuffle of its own each time. */
export const randomStart = (all = false) => `/ueben/zufall${all ? '?alle' : ''}`;

/** A part in the practice viewer, in the random mode; `all`: of any instrument, not only the member's own. */
export const randomHref = (partId: string, seed: number, all: boolean) => `/ueben/${encodeURIComponent(partId)}?zufall=${seed}${all ? '&alle' : ''}`;

/** The mode as the address names it; null outside it. */
export function readRandom(search: URLSearchParams): { seed: number; all: boolean } | null {
	const seed = readSeed(search.get('zufall'));
	return seed === null ? null : { seed, all: search.has('alle') };
}
