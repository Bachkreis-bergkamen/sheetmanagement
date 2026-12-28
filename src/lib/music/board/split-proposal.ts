import { parsePages, rangesText } from '../page-ranges.ts';

/**
 * How a file holding several parts could be cut, as an assistant proposes it over MCP and an
 * organiser confirms it on /stuecke/aufteilen.
 */
export interface SplitProposal {
	/** Each part with its pages in the order they are played, "1-2" or "1, 3, 2". One part alone: the file only gets its name. */
	parts: { part: string; pages: string }[];
	/** Pages no part gets: blank ones, or a part that is there twice. */
	leaveOut?: string;
	/** For the organiser, e.g. why it isn't sure. */
	note?: string;
	unsure?: boolean;
}

/** More pages than this aren't put on one sheet: that is a score, not a pile of parts. */
export const MAX_SHEET_PAGES = 30;
export const MAX_SPLIT_PARTS = 20;

/** What is wrong with a proposal for a file of `count` pages, in words for the assistant; null when it can be cut like this. */
export function proposalProblem({ parts, leaveOut }: SplitProposal, count: number): string | null {
	if (!parts.length || parts.length > MAX_SPLIT_PARTS) return `give 1 to ${MAX_SPLIT_PARTS} parts`;
	const used = new Set<number>();
	for (const { part, pages } of parts) {
		const read = parsePages(pages, count);
		if (!read) return `"${pages}" for "${part}" isn’t a range within pages 1 to ${count}`;
		if (new Set(read).size < read.length) return `"${pages}" for "${part}" names a page twice`;
		for (const page of read) used.add(page);
	}
	const left = leaveOut ? parsePages(leaveOut, count) : [];
	if (!left) return `"${leaveOut}" in leaveOut isn’t a range within pages 1 to ${count}`;
	const both = left.filter((page) => used.has(page));
	if (both.length) return `page ${rangesText(both)} is in leaveOut and in a part`;
	const forgotten = Array.from({ length: count }, (_, page) => page).filter((page) => !used.has(page) && !left.includes(page));
	return forgotten.length ? `page ${rangesText(forgotten)} is in no part; put it in leaveOut if it isn’t needed` : null;
}

/** Whether a file only needs another name: one part with every page as it lies. */
export const isRename = (cuts: { pages: number[] }[], count: number) => cuts.length === 1 && cuts[0].pages.length === count && cuts[0].pages.every((page, i) => page === i);
