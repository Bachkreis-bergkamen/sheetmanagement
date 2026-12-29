/**
 * Lays the lines cut from a score out on the part's pages. A score's staves are small: where they
 * would be hard to read from a stand, each line is cut at a barline and set larger, with clef and
 * key again at its start. Numbers in, numbers out, in millimetres of A4.
 */

export const PAGE = { width: 210, height: 297, margin: 12, bottom: 14 };
const INNER = PAGE.width - 2 * PAGE.margin;
/** Room for the title on the first page. */
export const TITLE = 30;
/** Between two lines. */
const SPACE = 3.5;
/** From the lowest to the highest staff line: printed parts have about 7. */
const STAFF = { wanted: 6.8, most: 8 };
/** A line of nothing but "Pause". */
const REST = 14;

export interface LineIn {
	width: number;
	gap: number;
	/** Where clef and key end, in gaps from the left. */
	key: number;
	bars: number[];
	/** The rows used between two points across. */
	rows: (from: number, to: number) => [number, number];
}
/** The instrument has no staff here: it rests this many bars. */
export interface RestIn {
	rest: number;
}

export interface Piece {
	/** The number of the line it is from. */
	line: number;
	from: number;
	to: number;
	/** Pixels of clef and key set before it, from the line's start. */
	key: number;
	top: number;
	bottom: number;
	/** Millimetres to a pixel. */
	scale: number;
	x: number;
	y: number;
}
export interface RestOut {
	rest: number;
	x: number;
	y: number;
	width: number;
	height: number;
}
export type Placed = Piece | RestOut;

/** Cut into `pieces` at the barlines nearest to equal lengths. */
function stretches(line: LineIn, pieces: number): [number, number][] {
	const cuts: number[] = [];
	for (let i = 1; i < pieces; i++) {
		const at = (line.width * i) / pieces;
		const bar = [...line.bars].filter((x) => x < line.width - line.gap * 4 && x > (cuts.at(-1) ?? 0) + line.gap * 8).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
		// No barline anywhere near: better small than cut through a bar.
		if (bar !== undefined && Math.abs(bar - at) < line.width / pieces / 1.6) cuts.push(bar);
	}
	const starts = [0, ...cuts];
	return starts.map((from, i) => [i ? from - line.gap * 0.25 : 0, i < cuts.length ? cuts[i] + line.gap * 0.35 : line.width]);
}

export function layout(lines: (LineIn | RestIn)[], { larger }: { larger: boolean }): Placed[][] {
	const music = lines.filter((line): line is LineIn => 'bars' in line);
	const heights = music.map((line) => (4 * line.gap * INNER) / line.width).sort((a, b) => a - b);
	const usual = heights[heights.length >> 1] ?? STAFF.wanted;
	const times = larger ? Math.max(1, Math.min(3, Math.round(STAFF.wanted / usual))) : 1;

	const pages: Placed[][] = [[]];
	let y = TITLE + PAGE.margin;
	const place = (height: number) => {
		if (y + height > PAGE.height - PAGE.bottom && pages.at(-1)!.length) {
			pages.push([]);
			y = PAGE.margin;
		}
		const at = y;
		y += height + SPACE;
		return at;
	};
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (!('bars' in line)) {
			let rest = line.rest;
			// Rests on several systems in a row are one.
			for (let next = lines[i + 1]; next && !('bars' in next); next = lines[++i + 1]) rest += next.rest;
			const at = place(REST);
			pages.at(-1)!.push({ rest, x: PAGE.margin, y: at, width: INNER, height: REST });
			continue;
		}
		const pieces = stretches(line, times).map(([from, to], n) => ({ from, to, key: n ? line.key * line.gap : 0 }));
		const widest = Math.max(...pieces.map(({ from, to, key }) => to - from + key));
		const scale = Math.min(INNER / widest, STAFF.most / (4 * line.gap));
		for (const { from, to, key } of pieces) {
			const [top, bottom] = line.rows(from, to);
			// Clef and key can reach further than the notes after them.
			const [keyTop, keyBottom] = key ? line.rows(0, key) : [top, bottom];
			const [high, low] = [Math.min(top, keyTop), Math.max(bottom, keyBottom)];
			const at = place((low - high) * scale);
			pages.at(-1)!.push({ line: i, from, to, key, top: high, bottom: low, scale, x: PAGE.margin, y: at });
		}
	}
	return pages;
}
