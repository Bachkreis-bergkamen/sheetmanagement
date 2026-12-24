/**
 * Cleaning a scanned page of music: specks, grey veils and copier edges away, notes and lines solid
 * black. Most bad scans in an archive are black and white already, with every grey turned into a
 * storm of dots, so raising the contrast alone does nothing: first the dots become greys again, then
 * what is evenly grey over a larger patch is taken as paper, and at last each connected bit of ink
 * has to look like music to stay. In doubt it stays: a speck too many is better than a missing dot.
 *
 * Plain numbers in and out, no canvas, so it runs in a worker as in tests.
 */

/** Ink from here on, of 255, once the paper is taken off: a lone pixel doesn't get there, two do. */
const INK = 26;
/** The same where the paper is grey from a storm of dots, which reach that far themselves. */
const INK_ON_GREY = 102;
/** Where this much is black, all of it is meant to be: the holes in a badly copied notehead. */
const FILLED = 107;
/** Or this part of the blackest close by: a line scanned soft or pale never gets as black as a beam. */
const FILLED_PART = 0.6;
/** A pixel this dark in the scan itself is drawn, if it belongs to something that stays. */
const DRAWN = 115;
/** Ink that is surely printed. Pencil and what is left of a veil hardly get there. */
const STRONG = 128;
/** Enough for a staff line, however pale, when looking for the staves. */
const PALE = 80;
/** Paper lighter than this is white. */
const SHADE = 14;
/** In black and white already this: staves drawn close together look that grey from afar. */
const GREY = 36;
/** Paper this dark is a copier's black edge, or something printed solid. */
const SOLID = 185;

/** From this share of holes in what should be black, or of ink that is only dirt, cleaning is worth suggesting. */
const GRAINY = 0.026;
const DIRTY = 0.02;

/** One bit per pixel, 1 is white, each row filled up to whole bytes: as a PDF wants it. */
export interface CleanPage {
	width: number;
	height: number;
	bits: Uint8Array<ArrayBuffer>;
	/** Whether the page needed it. A page that was cleaned once doesn't any more. */
	dirty: boolean;
}

/** Blurred along x or y with 1-4-6-4-1, enough to turn a screen of dots into a grey and leave a staff line a line. */
function blur(from: Uint8Array, to: Uint8Array, width: number, height: number, step: number) {
	to.set(from);
	const across = step === 1;
	const [startX, startY] = across ? [2, 0] : [0, 2];
	for (let y = startY; y < height - startY; y++)
		for (let i = y * width + startX, end = (y + 1) * width - startX; i < end; i++)
			to[i] = (from[i - 2 * step] + from[i + 2 * step] + 4 * (from[i - step] + from[i + step]) + 6 * from[i] + 8) >> 4;
}

/** The smallest or largest value within `reach` cells along both axes. */
function extreme(cells: Float32Array, columns: number, rows: number, reach: number, pick: (a: number, b: number) => number): Float32Array {
	const pass = (from: Float32Array, across: boolean) => {
		const to = new Float32Array(from.length);
		for (let row = 0; row < rows; row++)
			for (let column = 0; column < columns; column++) {
				const [at, size, step] = across ? [column, columns, 1] : [row, rows, columns];
				const i = row * columns + column;
				let value = from[i];
				for (let d = Math.max(-reach, -at); d <= Math.min(reach, size - 1 - at); d++) value = pick(value, from[i + d * step]);
				to[i] = value;
			}
		return to;
	};
	return pass(pass(cells, true), false);
}

/**
 * How far apart the staff lines are, in pixels: the most common step from one line to the next,
 * looking down and across (a page can lie on its side). Without staves, what is usual on the page's size.
 */
export function staffGap(ink: Uint8Array, width: number, height: number): number {
	const most = Math.round(Math.min(width, height) / 30);
	const count = (lines: number, length: number, start: number, step: number) => {
		const steps = new Uint32Array(most + 2);
		for (let line = 0; line < lines; line += 5) {
			let last = -1;
			let dark = false;
			for (let k = 0, i = line * start; k < length; k++, i += step) {
				const now = ink[i] > PALE;
				if (now && !dark) {
					if (last >= 0 && k - last <= most) steps[k - last]++;
					last = k;
				}
				dark = now;
			}
		}
		return steps;
	};
	let best = { gap: Math.min(width, height) / 120, times: Math.min(width, height) / 5 };
	const least = Math.max(5, Math.round(Math.min(width, height) / 250));
	for (const steps of [count(width, height, 1, width), count(height, width, width, 1)])
		for (let gap = least; gap <= most; gap++) {
			const times = steps[gap - 1] + steps[gap] + steps[gap + 1];
			if (times > best.times) best = { gap, times };
		}
	return best.gap;
}

/** Whether grey paper is a storm of black dots, as in a black and white scan, and not an even shade. */
function isStorm(grey: Uint8Array, width: number, height: number, dark: Float32Array, columns: number, block: number): boolean {
	let [pixels, extremes] = [0, 0];
	for (let y = 0; y < height; y++)
		for (let x = 0, row = Math.floor(y / block) * columns; x < width; x++) {
			if (dark[row + Math.floor(x / block)] < SHADE) continue;
			pixels++;
			const value = grey[y * width + x];
			if (value < 25 || value > 230) extremes++;
		}
	return extremes > pixels / 2;
}

/** How dark the paper itself is, per block: what stays dark over a patch larger than any note or beam. */
function paper(grey: Uint8Array, ink: Uint8Array, width: number, height: number, gap: number) {
	// Small enough that one fits between two staff lines.
	const block = Math.max(3, Math.round(gap / 3.5));
	const columns = Math.ceil(width / block);
	const rows = Math.ceil(height / block);
	const cells = new Float32Array(columns * rows);
	for (let row = 0; row < rows; row++)
		for (let column = 0; column < columns; column++) {
			let sum = 0;
			let count = 0;
			for (let y = row * block; y < Math.min(height, (row + 1) * block); y++)
				for (let x = column * block; x < Math.min(width, (column + 1) * block); x++) {
					sum += ink[y * width + x];
					count++;
				}
			cells[row * columns + column] = sum / count;
		}
	const reach = Math.max(1, Math.round((gap * 1.1) / block));
	const dark = extreme(extreme(cells, columns, rows, reach, Math.min), columns, rows, reach, Math.max);
	const storm = isStorm(grey, width, height, dark, columns, block);
	const lightest = storm ? GREY : SHADE;
	for (let i = 0; i < dark.length; i++) {
		if (dark[i] < lightest) dark[i] = 0;
		if (dark[i] < SOLID) continue;
		// Printed solid in the middle of a page is a picture or a label, not a copier's edge.
		const [x, y] = [(i % columns) / columns, Math.floor(i / columns) / rows];
		if (Math.min(x, y, 1 - x, 1 - y) > 0.08) dark[i] = 0;
	}
	return { dark, columns, rows, block, storm };
}

/** From how dark on a pixel is drawn, per small block: less where everything around is pale. */
function levels(clean: Uint8Array, width: number, height: number, gap: number) {
	const block = Math.max(2, Math.round(gap / 6));
	const columns = Math.ceil(width / block);
	const rows = Math.ceil(height / block);
	const cells = new Float32Array(columns * rows);
	for (let y = 0; y < height; y++)
		for (let x = 0, i = y * width, row = Math.floor(y / block) * columns; x < width; x++, i++) {
			const cell = row + Math.floor(x / block);
			if (clean[i] > cells[cell]) cells[cell] = clean[i];
		}
	const level = extreme(cells, columns, rows, 1, Math.max).map((most) => Math.min(FILLED, most * FILLED_PART));
	return { level, columns, block };
}

/** A connected bit of ink. */
interface Bit {
	area: number;
	strong: number;
	/** How much of it lies where the paper is grey. */
	onGrey: number;
	left: number;
	right: number;
	top: number;
	bottom: number;
}

type Verdict = 'stays' | 'goes' | 'goes if alone';

/** What a bit of ink is, as far as its size and blackness tell. Badly copied notes are as pale as pencil, so pale alone is no reason. */
function judge({ area, strong, onGrey, left, right, top, bottom }: Bit, gap: number, width: number, height: number): Verdict {
	const [w, h] = [right - left + 1, bottom - top + 1];
	const [long, short] = [Math.max(w, h), Math.min(w, h)];
	// The bar a copier draws where the paper ends: long, thick, and all of it in the margin.
	const inMargin = bottom < height * 0.08 || top > height * 0.92 || right < width * 0.06 || left > width * 0.94;
	if (inMargin && long > gap * 10 && short < gap * 3 && area / long > gap * 0.3) return 'goes';
	// A staccato dot is a third of a gap wide and black in the middle.
	const black = strong >= gap * gap * 0.04;
	// What sticks out of a grey patch without being black is the patch's own dots.
	if (onGrey > area / 2 && !(black && strong >= area * 0.15) && !(long >= gap * 0.7 && long >= short * 2.5 && short <= gap * 0.35 + long * 0.1)) return 'goes';
	if (black || long >= gap * 0.8) return 'stays';
	return 'goes if alone';
}

/** Where the bits lie: runs of ink as start, end and bit, with where each row begins among them. */
interface Runs {
	runs: number[];
	rowsAt: Uint32Array;
	root: (bit: number) => number;
}

/** Which bits stay. A small pale one does where there is something larger beside it: it is a piece of a pale note or letter. */
function staying(bits: Bit[], { runs, rowsAt, root }: Runs, gap: number, width: number, height: number): boolean[] {
	const verdicts = bits.map((bit) => (bit.area ? judge(bit, gap, width, height) : 'goes'));
	const tiny = bits.map(({ left, right, top, bottom }) => Math.max(right - left, bottom - top) + 1 < gap * 0.4);
	const cell = Math.max(2, Math.round(gap / 6));
	const columns = Math.ceil(width / cell);
	/** Which larger bit has ink in each cell: the first one met, or -2 for several. */
	const owner = new Int32Array(columns * Math.ceil(height / cell)).fill(-1);
	for (let y = 0; y < height; y++)
		for (let k = rowsAt[y]; k < rowsAt[y + 1]; k += 3) {
			const bit = root(runs[k + 2]);
			if (verdicts[bit] === 'goes' || (tiny[bit] && verdicts[bit] !== 'stays')) continue;
			const row = Math.floor(y / cell) * columns;
			for (let at = row + Math.floor(runs[k] / cell); at <= row + Math.floor((runs[k + 1] - 1) / cell); at++) owner[at] = owner[at] === -1 || owner[at] === bit ? bit : -2;
		}
	const beside = ({ left, right, top, bottom }: Bit, own: number) => {
		// Smaller than any dot in music: only right beside a letter or note can it be a piece of one.
		const by = gap * (Math.max(right - left, bottom - top) + 1 < gap * 0.25 ? 0.12 : 0.4);
		for (let y = Math.max(0, Math.floor((top - by) / cell)); y <= Math.floor(Math.min(height - 1, bottom + by) / cell); y++)
			for (let x = Math.max(0, Math.floor((left - by) / cell)); x <= Math.floor(Math.min(width - 1, right + by) / cell); x++) {
				const there = owner[y * columns + x];
				if (there !== -1 && there !== own) return true;
			}
		return false;
	};
	return bits.map((bit, i) => verdicts[i] === 'stays' || (verdicts[i] === 'goes if alone' && beside(bit, i)));
}

/** The page cleaned. `grey`: one byte per pixel, 0 black to 255 white, best at 300 dots per inch. */
export function cleanScan(grey: Uint8Array, width: number, height: number): CleanPage {
	let ink = new Uint8Array(grey.length);
	for (let i = 0; i < grey.length; i++) ink[i] = 255 - grey[i];
	let other = new Uint8Array(grey.length);
	for (const step of [1, width, 1, width]) {
		blur(ink, other, width, height, step);
		[ink, other] = [other, ink];
	}
	const gap = staffGap(ink, width, height);
	const { dark, columns, rows, block, storm } = paper(grey, ink, width, height, gap);

	// The paper taken off, between the blocks' middles in even steps.
	const clean = other;
	for (let y = 0; y < height; y++) {
		const v = Math.min(rows - 1, Math.max(0, (y + 0.5) / block - 0.5));
		const [row, down] = [Math.floor(v), v - Math.floor(v)];
		const [upper, lower] = [row * columns, Math.min(rows - 1, row + 1) * columns];
		for (let x = 0, i = y * width; x < width; x++, i++) {
			const u = Math.min(columns - 1, Math.max(0, (x + 0.5) / block - 0.5));
			const column = Math.floor(u);
			const next = Math.min(columns - 1, column + 1);
			const across = u - column;
			const shade = (dark[upper + column] * (1 - across) + dark[upper + next] * across) * (1 - down) + (dark[lower + column] * (1 - across) + dark[lower + next] * across) * down;
			const value = shade < 1 ? ink[i] : shade >= SOLID ? 0 : ((ink[i] - shade) * 255) / (255 - shade);
			// The last binary digit remembers whether dots of the paper itself may be left here.
			clean[i] = shade < 1 || !storm ? (value < INK ? 0 : value & ~1) : value < INK_ON_GREY ? 0 : value | 1;
		}
	}

	// Connected bits of ink, row by row in runs.
	const parent: number[] = [];
	const bits: Bit[] = [];
	const root = (at: number) => {
		while (parent[at] !== at) at = parent[at] = parent[parent[at]];
		return at;
	};
	const runs: number[] = []; // start, end, bit
	const rowsAt = new Uint32Array(height + 1);
	for (let y = 0; y < height; y++) {
		let above = y ? rowsAt[y - 1] : 0;
		const aboveEnd = rowsAt[y];
		rowsAt[y] = runs.length;
		for (let x = 0, i = y * width; x < width; x++, i++) {
			if (!clean[i]) continue;
			const start = x;
			let strong = 0;
			let onGrey = 0;
			for (; x < width && clean[i]; x++, i++) {
				if (clean[i] >= STRONG) strong++;
				onGrey += clean[i] & 1;
			}
			let bit = -1;
			while (above < aboveEnd && runs[above + 1] < start) above += 3;
			for (let k = above; k < aboveEnd && runs[k] <= x; k += 3) {
				const met = root(runs[k + 2]);
				if (bit < 0) bit = met;
				else if (met !== bit) {
					const [into, from] = [bits[bit], bits[met]];
					parent[met] = bit;
					into.area += from.area;
					into.strong += from.strong;
					into.onGrey += from.onGrey;
					into.left = Math.min(into.left, from.left);
					into.right = Math.max(into.right, from.right);
					into.top = Math.min(into.top, from.top);
					from.area = 0;
				}
			}
			if (bit < 0) {
				bit = bits.length;
				parent.push(bit);
				bits.push({ area: 0, strong: 0, onGrey: 0, left: start, right: x - 1, top: y, bottom: y });
			}
			const own = bits[bit];
			own.area += x - start;
			own.strong += strong;
			own.onGrey += onGrey;
			own.left = Math.min(own.left, start);
			own.right = Math.max(own.right, x - 1);
			own.bottom = y;
			runs.push(start, x, bit);
		}
		rowsAt[y + 1] = runs.length;
	}
	const stays = staying(bits, { runs, rowsAt, root }, gap, width, height);
	const { level, columns: across, block: small } = levels(clean, width, height, gap);
	let [drawn, holes, gone] = [0, 0, 0];
	const stride = Math.ceil(width / 8);
	const page = new Uint8Array(stride * height).fill(255);
	for (let y = 0; y < height; y++)
		for (let k = rowsAt[y]; k < rowsAt[y + 1]; k += 3) {
			if (!stays[root(runs[k + 2])]) {
				for (let i = y * width + runs[k]; i < y * width + runs[k + 1]; i++) if (255 - grey[i] >= DRAWN) gone++;
				continue;
			}
			// What was black already, and the holes in it.
			const row = Math.floor(y / small) * across;
			for (let x = runs[k]; x < runs[k + 1]; x++) {
				const black = 255 - grey[y * width + x] >= DRAWN;
				const value = clean[y * width + x];
				if (!black && value < level[row + Math.floor(x / small)]) continue;
				page[y * stride + (x >> 3)] &= ~(128 >> (x & 7));
				drawn++;
				if (!black && value >= STRONG) holes++;
			}
		}
	return { width, height, bits: page, dirty: holes > drawn * GRAINY || gone > (drawn + gone) * DIRTY };
}

/** Grey values from RGBA pixels, or null where the page is in colour: a cover or a photo is no music to clean. */
export function greyOf(rgba: Uint8ClampedArray): Uint8Array | null {
	const grey = new Uint8Array(rgba.length / 4);
	let coloured = 0;
	for (let i = 0, k = 0; i < grey.length; i++, k += 4) {
		const [r, g, b] = [rgba[k], rgba[k + 1], rgba[k + 2]];
		grey[i] = (r * 77 + g * 150 + b * 29) >> 8;
		if (Math.max(r, g, b) - Math.min(r, g, b) > 80) coloured++;
	}
	// A few marks in red pencil are no reason to leave a page dirty.
	return coloured > grey.length * 0.01 ? null : grey;
}

/** The page as RGBA pixels, at most this wide; smaller, thin lines turn grey instead of breaking up. */
export function pictureOf({ width, height, bits }: Pick<CleanPage, 'width' | 'height' | 'bits'>, wide: number) {
	const w = Math.min(width, wide);
	const h = Math.max(1, Math.round((height * w) / width));
	const stride = Math.ceil(width / 8);
	const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
	for (let y = 0; y < h; y++) {
		const [top, bottom] = [Math.floor((y * height) / h), Math.max(Math.floor(((y + 1) * height) / h), Math.floor((y * height) / h) + 1)];
		for (let x = 0; x < w; x++) {
			const [left, right] = [Math.floor((x * width) / w), Math.floor(((x + 1) * width) / w)];
			let white = 0;
			for (let v = top; v < bottom; v++) for (let u = left; u < right; u++) white += (bits[v * stride + (u >> 3)] >> (7 - (u & 7))) & 1;
			const i = (y * w + x) * 4;
			rgba[i] = rgba[i + 1] = rgba[i + 2] = Math.round((white * 255) / ((bottom - top) * (right - left)));
		}
	}
	return { width: w, height: h, rgba };
}
