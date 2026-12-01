/**
 * Pages to cut a combined part into ("Flöte 1 & 2" → Flöte 1 on pages 1–2, Flöte 2 on 3–4),
 * as librarians type them: "1-2", "3, 5-6". Pages count from 1; the PDF library counts from 0.
 */

/** The page indices (from 0) a range names, in order; undefined when it names a page outside the file or none. */
export function parsePages(text: string, count: number): number[] | undefined {
	const pages: number[] = [];
	// "1 - 2" as "1-2": spaces around the dash would otherwise make three chunks.
	for (const chunk of text.replace(/\s*([-–])\s*/g, '$1').split(/[,;\s]+/).filter(Boolean)) {
		const match = /^(\d{1,4})(?:[-–](\d{1,4}))?$/.exec(chunk);
		if (!match) return undefined;
		const from = Number(match[1]);
		const to = match[2] ? Number(match[2]) : from;
		if (from < 1 || to > count || to < from) return undefined;
		for (let page = from; page <= to; page++) pages.push(page - 1);
	}
	return pages.length ? pages : undefined;
}

/** "1-2", "3", for showing a range back. */
export function pagesText(from: number, to: number): string {
	return from === to ? String(from) : `${from}-${to}`;
}

/** The pages shared out evenly among `parts`, the first ones getting one more: 5 pages, 2 parts → "1-3", "4-5". */
export function evenPages(count: number, parts: number): string[] {
	if (parts < 1 || count < 1) return [];
	const size = Math.floor(count / parts);
	const extra = count % parts;
	const ranges: string[] = [];
	let start = 1;
	for (let i = 0; i < parts; i++) {
		const length = size + (i < extra ? 1 : 0);
		ranges.push(length ? pagesText(start, start + length - 1) : '');
		start += length;
	}
	return ranges;
}

/** Page indices (from 0) back as a range text, in order and joined: [0, 1, 2, 4] → "1-3, 5". */
export function rangesText(indices: number[]): string {
	const pages = [...new Set(indices)].sort((a, b) => a - b).map((index) => index + 1);
	const ranges: string[] = [];
	for (let i = 0; i < pages.length; i++) {
		const from = pages[i];
		while (pages[i + 1] === pages[i] + 1) i++;
		ranges.push(pagesText(from, pages[i]));
	}
	return ranges.join(', ');
}
