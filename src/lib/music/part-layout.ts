import type { Bar, Inked, Item, Rests, Run } from './part-bars.ts';

/**
 * Sets a part's bars like a printed part: staves of one size, lines filled from edge to edge, the
 * staves at one distance down the page. Numbers in, numbers out, in millimetres of A4.
 */

export const PAGE = { width: 210, height: 297, margin: 12, top: 12, bottom: 13 };
const INNER = PAGE.width - 2 * PAGE.margin;
/** Room for the title on the first page. */
export const TITLE = 23;
/** From the lowest to the highest staff line, as in printed parts. */
export const STAFF = 6.8;
const GAP = STAFF / 4;
/** From one staff to the next: the closest, and the widest to fill a page. Only notes far off the staff push two lines further apart. */
const CLOSE = [9.5, 8];
const WIDE = 13;
/** Between the ink of two lines. */
const CLEAR = 1.2;

/** A stretch of a line from the score, put at a place across the page. */
export interface Piece {
	line: number;
	from: number;
	to: number;
	x: number;
	width: number;
}
export interface RestOut {
	rest: number;
	x: number;
	width: number;
}
export interface LineOut {
	/** Of its top staff line. */
	y: number;
	width: number;
	/** 1, or less for a bar too long for the page. */
	scale: number;
	pieces: Piece[];
	rests: RestOut[];
}

/** How wide an empty stretch is set, in gaps: as it usually is, and at least. */
const usual = (wide: number) => (wide <= 1 ? wide : 1 + (wide - 1) * 0.5);
const least = (wide: number) => (wide <= 0.9 ? wide : 0.9 + (wide - 0.9) * 0.15);
const REST = { usual: 13, least: 9 };
/** A bar of rest alone still looks like a bar. */
const BAR = 5;

/** What one more line costs: as printed parts do it, then closer where that saves a page. */
const LINE = [0.35, 0.9, 2, 5];

interface Size {
	usual: number;
	least: number;
}
/** Room for the letter a rest begins with. */
const overOf = ({ over }: Rests, gaps: number[]) => (over ? (over.to - over.from) / gaps[over.line] : 0);
function sizeOf(item: Item, gaps: number[]): Size {
	if ('rest' in item) {
		const more = overOf(item, gaps);
		return { usual: REST.usual + more, least: REST.least + more };
	}
	const gap = gaps[item.line];
	const sum = (of: (wide: number) => number) => item.runs.reduce((all, { from, to, empty }) => all + (empty ? of((to - from) / gap) : (to - from) / gap), 0);
	return { usual: Math.max(BAR, sum(usual)), least: Math.max(BAR, sum(least)) };
}

interface Broken {
	items: Item[];
	/** The line of the score its clef and key are from. */
	head: number;
}

/** Where the lines break so that all are about equally full. */
function broken(items: Item[], lines: (Inked | Rests)[], sizes: Size[], each: number): Broken[] {
	const room = INNER / GAP;
	const headOf = (at: number) => {
		const bar = items.slice(at).find((item): item is Bar => 'runs' in item) ?? items.findLast((item): item is Bar => 'runs' in item);
		return bar?.line ?? -1;
	};
	const best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }];
	for (let end = 1; end <= items.length; end++) {
		best[end] = { cost: Infinity, from: end - 1 };
		const next = items[end];
		const forced = end === items.length || ('runs' in next && next.breaks);
		let [usual, least] = [0, 0];
		for (let from = end - 1; from >= 0; from--) {
			const item = items[from];
			usual += sizes[from].usual;
			least += sizes[from].least;
			const line = headOf(from);
			const head = line < 0 ? 0 : (lines[line] as Inked).head / (lines[line] as Inked).gap;
			const free = room - head;
			if (least > free && from < end - 1) {
				// Only bars that may not be parted are set smaller to fit.
				const held = items.slice(from + 1, end).some((each) => 'runs' in each && each.stuck && !each.first);
				if (!held || least > free * 2) break;
			}
			const fill = usual / free;
			const cost = least > free ? 100 * (least / free) : fill > 1 ? ((usual - free) / Math.max(0.1, usual - least)) ** 2 : forced ? 0.1 * (1 - fill) : 4 * (1 - fill) ** 2;
			const may = !('runs' in item) || item.first || !(item.stuck || item.glued);
			if (may && best[from].cost + cost + each < best[end].cost) best[end] = { cost: best[from].cost + cost + each, from };
			if ('runs' in item && item.breaks) break;
		}
	}
	const found: Broken[] = [];
	for (let end = items.length; end > 0; end = best[end].from) found.unshift({ items: items.slice(best[end].from, end), head: headOf(best[end].from) });
	return found;
}

/** A line's bars put side by side, its empty stretches sized so that it ends at the margin. */
function spread({ items, head }: Broken, lines: (Inked | Rests)[], last: boolean): LineOut {
	const gapOf = (line: number) => (lines[line] as Inked).gap;
	const from = head < 0 ? 0 : (lines[head] as Inked).head;
	const start = head < 0 ? 0 : from / gapOf(head);
	const room = INNER / GAP - start;
	const gaps = lines.map((line) => ('gap' in line ? line.gap : 1));
	const sizes = items.map((item) => sizeOf(item, gaps));
	const sum = (key: keyof Size) => sizes.reduce((all, size) => all + size[key], 0);
	const scale = Math.min(1, (room + start) / (sum('least') + start));
	const free = scale < 1 ? sum('least') : room;
	/** Between least and usual up to 1, beyond that the empty stretches grow. */
	const share = Math.min(1, (free - sum('least')) / Math.max(0.01, sum('usual') - sum('least')));
	const wide = (run: Run, gap: number) => {
		const width = (run.to - run.from) / gap;
		return run.empty ? least(width) + (usual(width) - least(width)) * share : width;
	};
	const widths = items.map((item) => ('rest' in item ? REST.least + (REST.usual - REST.least) * share + overOf(item, gaps) : item.runs.map((run) => wide(run, gapOf(item.line)))));
	const total = widths.flat().reduce((all, width) => all + width, 0);
	// A short last line stays short.
	const left = last && total < room * 0.7 ? 0 : Math.max(0, free - total);
	const empty = items.reduce((all, item, i) => all + ('rest' in item ? (widths[i] as number) : item.runs.reduce((each, run, n) => each + (run.empty ? (widths[i] as number[])[n] : 0), 0)), 0);
	const grow = empty ? 1 + left / empty : 1;

	const pieces: Piece[] = [];
	const rests: RestOut[] = [];
	const unit = GAP * scale;
	let x = PAGE.margin;
	const put = (width: number) => {
		const at = x;
		x += width * unit;
		return { x: at, width: width * unit };
	};
	if (head >= 0) pieces.push({ line: head, from: 0, to: from, ...put(start) });
	items.forEach((item, i) => {
		if ('rest' in item) {
			const over = overOf(item, gaps);
			if (item.over) pieces.push({ ...item.over, ...put(over) });
			rests.push({ rest: item.rest, ...put((widths[i] as number) * grow - over) });
		}
		else
			item.runs.forEach((run, n) => {
				const placed = put((widths[i] as number[])[n] * (run.empty ? grow : 1));
				if (!run.empty) pieces.push({ line: item.line, from: run.from, to: run.to, ...placed });
			});
	});
	return { y: 0, width: x - PAGE.margin, scale, pieces, rests };
}

/** How far a line's ink reaches over and under its staff, in each of these many millimetres across. */
const STEP = 2;
function reachOf(out: LineOut, lines: (Inked | Rests)[]): { over: Float32Array; under: Float32Array } {
	const over = new Float32Array(Math.ceil(PAGE.width / STEP));
	const under = new Float32Array(over.length);
	const mark = (x: number, high: number, low: number) => {
		const at = Math.max(0, Math.min(over.length - 1, Math.floor(x / STEP)));
		over[at] = Math.max(over[at], high);
		under[at] = Math.max(under[at], low);
	};
	for (const { line, from, to, x, width } of out.pieces) {
		const { greys, width: across, height, top, bottom, gap } = lines[line] as Inked;
		const size = (GAP * out.scale) / gap;
		for (let column = from; column < to; column++) {
			let first = 0;
			while (first < top[column] && greys[first * across + column] >= 170) first++;
			let last = height - 1;
			while (last > bottom[column] && greys[last * across + column] >= 170) last--;
			mark(x + ((column - from) / (to - from)) * width, Math.max(0, top[column] - first) * size, Math.max(0, last - bottom[column]) * size);
		}
	}
	// The number over several bars of rest.
	for (const { x, width } of out.rests) for (let at = x + width / 2 - 5; at < x + width / 2 + 5; at += STEP) mark(at, GAP * 3, 0);
	return { over, under };
}

export const layout = (lines: (Inked | Rests)[], items: Item[]): LineOut[][] => LINE.map((each) => paged(lines, items, each)).reduce((best, pages) => (pages.length < best.length ? pages : best));

function paged(lines: (Inked | Rests)[], items: Item[], each: number): LineOut[][] {
	const gaps = lines.map((line) => ('gap' in line ? line.gap : 1));
	const rows = broken(items, lines, items.map((item) => sizeOf(item, gaps)), each);
	const set = rows.map((row, i) => {
		const next = rows[i + 1]?.items[0];
		return spread(row, lines, !next || ('runs' in next && next.breaks));
	});
	const reach = set.map((line) => reachOf(line, lines));
	const tall = (i: number) => STAFF * set[i].scale;
	/** From the staff of line `i` to the next one, at least. */
	const needed = set.map((_, i) => (i + 1 < set.length ? CLEAR + reach[i].under.reduce((most, under, x) => Math.max(most, under + Math.max(reach[i + 1].over[x], reach[i + 1].over[x + 1] ?? 0, reach[i + 1].over[x - 1] ?? 0)), 0) : 0));
	const over = reach.map((each) => Math.max(...each.over));
	const under = reach.map((each) => Math.max(...each.under));
	const roomOn = (page: number) => PAGE.height - PAGE.bottom - PAGE.top - (page ? 0 : TITLE);
	/** The height of some lines on one page at this distance. */
	const heightOf = (from: number, to: number, apart: number) => {
		let height = over[from] + under[to - 1];
		for (let i = from; i < to; i++) height += tall(i) + (i + 1 < to ? Math.max(apart, needed[i]) : 0);
		return height;
	};
	const startsAt = (apart: number) => {
		const starts = [0];
		for (let i = 1; i < set.length; i++) if (heightOf(starts.at(-1)!, i + 1, apart) > roomOn(starts.length - 1)) starts.push(i);
		return starts;
	};
	// Closer together only where that saves a page.
	const starts = CLOSE.map(startsAt).reduce((best, each) => (each.length < best.length ? each : best));
	let before = WIDE;
	return starts.map((from, page) => {
		const to = starts[page + 1] ?? set.length;
		let apart = CLOSE[1];
		while (apart < WIDE && heightOf(from, to, apart + 0.1) <= roomOn(page)) apart += 0.1;
		// A last page that isn't full looks like the one before it.
		if (to === set.length) apart = Math.min(apart, before);
		before = apart;
		let y = PAGE.top + (page ? 0 : TITLE) + (from < set.length ? over[from] : 0);
		return set.slice(from, to).map((line, n) => {
			const at = y;
			y += tall(from + n) + Math.max(apart, needed[from + n]);
			return { ...line, y: at };
		});
	});
}
