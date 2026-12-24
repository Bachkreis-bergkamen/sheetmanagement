import { parsePages, rangesText } from '../page-ranges.ts';

/**
 * Cutting one PDF into parts, as the librarian sets it up on the board: each part with the
 * pages it gets, typed ("1-2") or given by clicking a page.
 */
export interface SplitTarget {
	part: string;
	pages: string;
}

/** A part to cut out, its pages as indices from 0. */
export interface Cut {
	part: string;
	pages: number[];
}

/** Each part to cut out gets a colour, its pages in the preview too. */
const HUES = [250, 25, 150, 300, 70, 190];

/** The colour of the part at `index`; 0 for a page that goes to none (-1). */
export const hueOf = (index: number): number => HUES[index % HUES.length] ?? 0;

/** Which part each page goes to (-1: none), as the page fields say. */
export function pageOwners(targets: SplitTarget[], count: number): number[] {
	const read = targets.map((target) => parsePages(target.pages, count) ?? []);
	return Array.from({ length: count }, (_, page) => read.findIndex((pages) => pages.includes(page)));
}

/** The page fields after a click on a page: it goes to the next part, after the last to none. */
export function cyclePage(targets: SplitTarget[], count: number, page: number): string[] {
	const owner = pageOwners(targets, count)[page];
	const next = owner + 1 < targets.length ? owner + 1 : -1;
	return targets.map((target, i) => {
		const pages = (parsePages(target.pages, count) ?? []).filter((each) => each !== page);
		return rangesText(i === next ? [...pages, page] : pages);
	});
}

/** What to cut; or what is wrong: a part without a name or pages, or two for one part (the second would overwrite the first). */
export function cutsOf(targets: SplitTarget[], count: number): Cut[] | 'incomplete' | 'samePart' {
	const cuts: Cut[] = [];
	for (const target of targets) {
		const part = target.part.trim();
		const pages = parsePages(target.pages, count);
		if (!part || !pages) return 'incomplete';
		cuts.push({ part, pages });
	}
	return new Set(cuts.map((cut) => cut.part.toLowerCase())).size < cuts.length ? 'samePart' : cuts;
}
