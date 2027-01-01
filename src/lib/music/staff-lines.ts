import type { Ink } from './scan-look.ts';

/**
 * Where the lines of music are on a page, for the bar that follows a recording: each staff of a
 * part, or each system of a score (its staves joined at the left). Looked for in narrow strips
 * across the page, so a scan that lies a little crooked is read too. Plain numbers in and out,
 * no canvas, so it runs in tests as in the browser.
 */

/** A line of music on its page, in parts of the page's width and height (0 to 1, y down). */
export interface MusicLine {
	/** Where its music begins, after the clef, and ends. */
	x0: number;
	x1: number;
	y0: number;
	y1: number;
}

/** Strips the page is cut into; a staff must show in this many of them, and may be hidden by notes in a few. */
const STRIPS = 24;
const MIN_STRIPS = 5;
const HIDDEN_STRIPS = 4;
/** How much of a strip a staff line fills with ink. */
const FILLED = 0.62;
/** The clef and key at the start of every line, in gaps between staff lines. */
const CLEF = 5;

/** One staff in one strip: its outer lines, and the gap between two lines. */
interface Piece {
	top: number;
	bottom: number;
	gap: number;
}
interface Staff {
	pieces: Map<number, Piece>;
	left: number;
	right: number;
}

/** The middles of the rows that are inked nearly all across the strip. */
function filledRows(bits: Uint8Array, width: number, height: number, from: number, to: number): number[] {
	const rows: number[] = [];
	const full = (to - from) * FILLED;
	// A thin line on a crooked page moves down a row within a strip: a point counts with the one below it.
	let start = -1;
	for (let y = 0; y <= height; y++) {
		let count = 0;
		if (y < height - 1) for (let x = from, i = y * width + from; x < to; x++, i++) count += bits[i] | bits[i + width];
		const on = count >= full;
		if (on && start < 0) start = y;
		if (!on && start >= 0) {
			// Thicker than any staff line: a beam or a black edge.
			if (y - start <= height / 120 + 3) rows.push((start + y) / 2);
			start = -1;
		}
	}
	return rows;
}

/** Five rows at the same distance are a staff; rows in between (a beam, a ledger line) are passed over. */
function stavesIn(rows: number[], widest: number): Piece[] {
	const found: Piece[] = [];
	for (let first = 0; first < rows.length; first++) {
		if (found.length && rows[first] <= found[found.length - 1].bottom) continue;
		for (let second = first + 1; second < rows.length; second++) {
			const gap = rows[second] - rows[first];
			if (gap < 3) continue;
			if (gap > widest) break;
			let last = rows[second];
			let lines = 2;
			for (let i = second + 1; i < rows.length && lines < 5; i++) {
				const step = rows[i] - last;
				if (step > gap * 1.25 + 1) break;
				if (step < gap * 0.75 - 1) continue;
				last = rows[i];
				lines++;
			}
			if (lines < 5) continue;
			found.push({ top: rows[first], bottom: last, gap: (last - rows[first]) / 4 });
			break;
		}
	}
	return found;
}

/** Staves followed from strip to strip, from the left. */
function follow(strips: Piece[][], stripWidth: number): Staff[] {
	const staves: { pieces: Map<number, Piece>; last: number }[] = [];
	strips.forEach((pieces, strip) => {
		for (const piece of pieces) {
			const known = staves.find(({ pieces: before, last }) => {
				const { top, gap } = before.get(last)!;
				return last < strip && strip - last <= HIDDEN_STRIPS && Math.abs(top - piece.top) < gap * 1.5 && Math.abs(gap - piece.gap) < gap * 0.3;
			});
			if (known) {
				known.pieces.set(strip, piece);
				known.last = strip;
			} else staves.push({ pieces: new Map([[strip, piece]]), last: strip });
		}
	});
	return staves
		.filter(({ pieces }) => pieces.size >= MIN_STRIPS)
		.map(({ pieces, last }) => ({ pieces, left: [...pieces.keys()][0] * stripWidth, right: (last + 1) * stripWidth }));
}

/** The staff's true ends: outwards through the strips it was found in, as long as its lines go on. */
function reach(bits: Uint8Array, width: number, height: number, staff: Staff, by: 1 | -1): number {
	const stripWidth = Math.floor(width / STRIPS);
	const strips = [...staff.pieces.keys()];
	const { top, gap } = staff.pieces.get(by < 0 ? strips[0] : strips[strips.length - 1])!;
	const slack = Math.max(1, Math.round(gap / 4));
	// From the inner end of its outermost strip: the staff may begin in the middle of that one.
	let x = by < 0 ? Math.min(width, (strips[0] + 1) * stripWidth) - 1 : strips[strips.length - 1] * stripWidth;
	let missed = 0;
	for (let at = x; at >= 0 && at < width && missed <= gap; at += by) {
		let lines = 0;
		for (let line = 0; line < 5; line++) {
			const row = Math.round(top + line * gap);
			for (let y = Math.max(0, row - slack); y <= Math.min(height - 1, row + slack); y++)
				if (bits[y * width + at]) {
					lines++;
					break;
				}
		}
		if (lines >= 4) {
			x = at;
			missed = 0;
		} else missed++;
	}
	return x;
}

const edge = (staff: Staff, side: 'top' | 'bottom', at: 'left' | 'all') => {
	const pieces = [...staff.pieces.values()];
	const values = pieces.map((piece) => piece[side]);
	return at === 'left' ? values[0] : side === 'top' ? Math.min(...values) : Math.max(...values);
};
const gapOf = (staff: Staff) => [...staff.pieces.values()][0].gap;

/** Whether a line runs down from one staff to the next at their left end, as it joins the staves of a system. */
function joined(bits: Uint8Array, width: number, above: Staff, below: Staff): boolean {
	const from = Math.round(edge(above, 'bottom', 'left')) + 2;
	const to = Math.round(edge(below, 'top', 'left')) - 2;
	if (to <= from) return true;
	const gap = gapOf(above);
	const left = Math.max(1, Math.round(Math.min(above.left, below.left) - gap));
	const right = Math.min(width - 2, Math.round(Math.max(above.left, below.left) + gap));
	for (let x = left; x <= right; x++) {
		let inked = 0;
		for (let y = from; y < to; y++) if (bits[y * width + x - 1] || bits[y * width + x] || bits[y * width + x + 1]) inked++;
		if (inked >= (to - from) * 0.92) return true;
	}
	return false;
}

/** One staff as it lies on its page, in pixels: its outer lines at the middle of each strip across the page. */
export interface StaffShape {
	left: number;
	right: number;
	/** Between two of its lines. */
	gap: number;
	tops: number[];
	bottoms: number[];
	stripWidth: number;
}

/** The staves of a page, from the top, in the systems a line at their left joins them to. */
function foundSystems(bits: Uint8Array, width: number, height: number): Staff[][] {
	const stripWidth = Math.floor(width / STRIPS);
	const rows = Array.from({ length: STRIPS }, (_, i) => filledRows(bits, width, height, i * stripWidth, (i + 1) * stripWidth));
	let strips = rows.map((each) => stavesIn(each, height / 40));
	// Percussion on single lines can look like one huge staff, and hide the next: far wider than the page's others is none.
	const gaps = strips.flat().map((piece) => piece.gap).sort((a, b) => a - b);
	const usual = gaps[gaps.length >> 1];
	if (gaps.at(-1)! > usual * 1.6) strips = rows.map((each) => stavesIn(each, usual * 1.6));
	const staves = follow(strips, stripWidth)
		.map((staff) => ({ ...staff, left: reach(bits, width, height, staff, -1), right: reach(bits, width, height, staff, 1) }))
		.sort((a, b) => edge(a, 'top', 'all') - edge(b, 'top', 'all'));

	const systems: Staff[][] = [];
	for (const staff of staves) {
		const system = systems[systems.length - 1];
		if (system && joined(bits, width, system[system.length - 1], staff)) system.push(staff);
		else systems.push([staff]);
	}
	return systems;
}

export function bitsOf({ width, height, xs, ys }: Ink): Uint8Array {
	const bits = new Uint8Array(width * height);
	for (let i = 0; i < xs.length; i++) bits[ys[i] * width + xs[i]] = 1;
	return bits;
}

/** Every staff of a page with its shape, system by system: for cutting a part out of a score. */
export function staffSystems(ink: Ink): StaffShape[][] {
	const stripWidth = Math.floor(ink.width / STRIPS);
	return foundSystems(bitsOf(ink), ink.width, ink.height).map((system) =>
		system.map((staff) => {
			const strips = [...staff.pieces.keys()].sort((a, b) => a - b);
			// A strip where notes hid the staff takes the nearest one's lines.
			const at = (strip: number) => staff.pieces.get(strips.reduce((best, each) => (Math.abs(each - strip) < Math.abs(best - strip) ? each : best)))!;
			const pieces = Array.from({ length: STRIPS }, (_, strip) => at(strip));
			const gaps = [...staff.pieces.values()].map((piece) => piece.gap).sort((a, b) => a - b);
			return { left: staff.left, right: staff.right, gap: gaps[gaps.length >> 1], tops: pieces.map((piece) => piece.top), bottoms: pieces.map((piece) => piece.bottom), stripWidth };
		})
	);
}

/** The lines of music on a page, from the top; none when it holds no staves (a cover, text). */
export function musicLines(ink: Ink): MusicLine[] {
	const { width, height } = ink;
	return foundSystems(bitsOf(ink), width, height).map((system) => {
		const gap = gapOf(system[0]);
		const left = Math.min(...system.map((staff) => staff.left));
		const right = Math.max(...system.map((staff) => staff.right));
		return {
			x0: Math.min(left + CLEF * gap, (left + right) / 2) / width,
			x1: (right + 1) / width,
			y0: Math.max(0, edge(system[0], 'top', 'all') - gap * 2) / height,
			y1: Math.min(height, edge(system[system.length - 1], 'bottom', 'all') + gap * 2) / height
		};
	});
}
