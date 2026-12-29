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
/** Dots strewn over the paper reach this far above their own grey, times the root of how black it is: four times their spread. */
const STORM = 204;
/** Averaged over so many pixels to one side, strewn dots spread less than half as far: a thin line stands out that a single spot of it doesn't. */
const STRETCH = 24;
const STORM_ALONG = STORM / 2.2;
/** Where this much is black, all of it is meant to be: the holes in a badly copied notehead. */
const FILLED = 107;
/** Or this part of the blackest close by: a line scanned soft or pale never gets as black as a beam. */
const FILLED_PART = 0.6;
/** A pixel this dark in the scan itself is drawn, if it belongs to something that stays. */
const DRAWN = 115;
/** Ink that is surely printed. Pencil and what is left of a veil hardly get there. */
const STRONG = 128;
/** A staff line stands out from what is above and below it by this much, however pale. */
const PALE = 40;
/** Paper lighter than this is white. */
const SHADE = 14;
/** In black and white already this: staves drawn close together look that grey from afar. */
const GREY = 36;
/** Paper is grained all over where fewer blocks than this have a white spot left. */
const WHITE_SPOTS = 0.12;
/** Or where this share of all pixels is a speck standing alone. Printing has next to none. */
const SPECKLED = 0.002;
/** Where less than this much of a tile has anything on it, that is print and not paper. */
const LEAST_PAPER = 0.15;
/** Grained paper lighter than this is white. */
const FAINT = 4;
/** Paper this dark is a copier's black edge, or something printed solid. */
const SOLID = 185;

/** From this share of holes in what should be black, or of ink that is only dirt, cleaning is worth suggesting. */
const GRAINY = 0.026;
const DIRTY = 0.02;
/** Or from this share of the page under a grey veil. */
const VEILED = 0.25;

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

/** So many pixels to each side are averaged when looking for staff lines: short enough for a crooked page. */
const ALONG = 12;

/**
 * How far apart the staff lines are, in pixels: the most common step from one line to the next,
 * looking down and across (a page can lie on its side), and which of the two it was. Without staves, what is usual on the page's size.
 */
function staves(ink: Uint8Array, width: number, height: number) {
	const most = Math.round(Math.min(width, height) / 30);
	const count = (lines: number, length: number, start: number, step: number) => {
		const steps = new Uint32Array(most + 2);
		const sums = new Float32Array(length + 1);
		for (let line = ALONG; line < lines - ALONG; line += 7) {
			// Averaged along the staves, so grain doesn't count as lines.
			for (let k = 0, i = line * start; k < length; k++, i += step) {
				let sum = 0;
				for (let d = -ALONG; d <= ALONG; d += 2) sum += ink[i + d * start];
				sums[k + 1] = sums[k] + sum / (ALONG + 1);
			}
			let last = -1;
			let dark = false;
			for (let k = 0; k < length; k++) {
				const [from, to] = [Math.max(0, k - most), Math.min(length, k + most + 1)];
				const now = sums[k + 1] - sums[k] > (sums[to] - sums[from]) / (to - from) + PALE;
				if (now && !dark) {
					if (last >= 0 && k - last <= most) steps[k - last]++;
					last = k;
				}
				dark = now;
			}
		}
		return steps;
	};
	let best = { gap: Math.min(width, height) / 120, times: Math.min(width, height) / 7, onSide: false };
	const least = Math.max(5, Math.round(Math.min(width, height) / 250));
	for (const onSide of [false, true]) {
		const steps = onSide ? count(height, width, width, 1) : count(width, height, 1, width);
		for (let gap = least; gap <= most; gap++) {
			const times = steps[gap - 1] + steps[gap] + steps[gap + 1];
			if (times > best.times) best = { gap, times, onSide };
		}
	}
	return best;
}

/** Whether grey paper is a storm of black dots, as in a black and white scan, and not an even shade. */
function isStorm(grey: Uint8Array, width: number, height: number, dark: Float32Array, columns: number, block: number): boolean {
	let [pixels, extremes] = [0, 0];
	for (let y = 0; y < height; y++)
		for (let x = 0, row = Math.floor(y / block) * columns; x < width; x++) {
			if (dark[row + Math.floor(x / block)] < FAINT) continue;
			pixels++;
			const value = grey[y * width + x];
			if (value < 25 || value > 230) extremes++;
		}
	return extremes > pixels / 2;
}

/** How many specks start in each block: dark pixels with nothing dark in the ring two pixels away. */
function specks(grey: Uint8Array, width: number, height: number, columns: number, rows: number, block: number): Float32Array {
	const counts = new Float32Array(columns * rows);
	const ring: number[] = [];
	for (let d = -2; d <= 2; d++) ring.push(d - 2 * width, d + 2 * width);
	for (let d = -1; d <= 1; d++) ring.push(d * width - 2, d * width + 2);
	const lightest = 255 - DRAWN;
	for (let y = 2; y < height - 2; y++)
		for (let x = 2, i = y * width + 2, row = Math.floor(y / block) * columns; x < width - 2; x++, i++) {
			if (grey[i] > lightest) continue;
			let alone = true;
			for (let k = 0; alone && k < ring.length; k++) alone = grey[i + ring[k]] > lightest;
			if (alone) counts[row + Math.floor(x / block)]++;
		}
	return counts;
}

/**
 * How grey paper is that is grained all over, per block, and 0 where it isn't: `level` in even steps,
 * `most` the darkest close by, since at the edge of the paper that is a step and not a slope. Told
 * from tiles as high as a staff, by their lighter blocks: the darker three quarters may be music.
 */
function grain(cells: Float32Array, spots: Float32Array, alone: Float32Array, columns: number, rows: number, block: number, gap: number) {
	const size = Math.round((gap * 4) / block);
	const across = Math.max(1, Math.round(columns / size));
	const down = Math.max(1, Math.round(rows / size));
	const levels = new Float32Array(across * down);
	// The lighter quarter of evenly strewn dots is lighter than their average by this, times its root.
	const lighter = (0.67 * Math.sqrt(255)) / (block + 2.5);
	for (let v = 0; v < down; v++)
		for (let u = 0; u < across; u++) {
			const values: number[] = [];
			let [white, specked] = [0, 0];
			const blocks = (Math.floor(((v + 1) * rows) / down) - Math.floor((v * rows) / down)) * (Math.floor(((u + 1) * columns) / across) - Math.floor((u * columns) / across));
			for (let row = Math.floor((v * rows) / down); row < Math.floor(((v + 1) * rows) / down); row++)
				for (let column = Math.floor((u * columns) / across); column < Math.floor(((u + 1) * columns) / across); column++) {
					const i = row * columns + column;
					specked += alone[i];
					// Beside the paper there is nothing at all.
					if (cells[i] < 1) continue;
					values.push(cells[i]);
					white += spots[i];
				}
			values.sort((a, b) => a - b);
			const quarter = values[Math.floor(values.length / 4)];
			const tile = v * across + u;
			const speckled = specked > values.length * block * block * SPECKLED;
			// A few letters on white paper are no grey paper.
			if (values.length < blocks * LEAST_PAPER || (!speckled && white > values.length * WHITE_SPOTS)) continue;
			levels[tile] = speckled ? (lighter + Math.sqrt(lighter * lighter + 4 * quarter)) ** 2 / 4 : quarter;
		}
	const level = spread(levels, across, down, columns, rows).map((value) => (value < FAINT ? 0 : value));
	const most = spread(levels, across, down, columns, rows, true);
	return { level, most };
}

/** A small grid drawn over a larger one: in even steps between the middles of its cells, or the largest of those around. */
function spread(from: Float32Array, across: number, down: number, columns: number, rows: number, largest = false): Float32Array {
	const to = new Float32Array(columns * rows);
	for (let row = 0; row < rows; row++) {
		const v = Math.min(down - 1, Math.max(0, ((row + 0.5) * down) / rows - 0.5));
		const [top, below] = [Math.floor(v), v - Math.floor(v)];
		const bottom = Math.min(down - 1, top + 1);
		for (let column = 0; column < columns; column++) {
			const u = Math.min(across - 1, Math.max(0, ((column + 0.5) * across) / columns - 0.5));
			const [left, beside] = [Math.floor(u), u - Math.floor(u)];
			const right = Math.min(across - 1, left + 1);
			const [a, b, c, d] = [from[top * across + left], from[top * across + right], from[bottom * across + left], from[bottom * across + right]];
			to[row * columns + column] = largest ? Math.max(a, b, c, d) : (a * (1 - beside) + b * beside) * (1 - below) + (c * (1 - beside) + d * beside) * below;
		}
	}
	return to;
}

/** How dark the paper itself is, per block: what stays dark over a patch larger than any note or beam. */
function paper(grey: Uint8Array, ink: Uint8Array, width: number, height: number, gap: number) {
	// Small enough that one fits between two staff lines.
	const block = Math.max(3, Math.round(gap / 3.5));
	const columns = Math.ceil(width / block);
	const rows = Math.ceil(height / block);
	const cells = new Float32Array(columns * rows);
	/** 1 where a block has a white spot. */
	const spots = new Float32Array(columns * rows);
	for (let row = 0; row < rows; row++)
		for (let column = 0; column < columns; column++) {
			let sum = 0;
			let count = 0;
			let least = 255;
			for (let y = row * block; y < Math.min(height, (row + 1) * block); y++)
				for (let x = column * block; x < Math.min(width, (column + 1) * block); x++) {
					const value = ink[y * width + x];
					sum += value;
					if (value < least) least = value;
					count++;
				}
			cells[row * columns + column] = sum / count;
			spots[row * columns + column] = least <= 2 ? 1 : 0;
		}
	const reach = Math.max(1, Math.round((gap * 1.1) / block));
	const dark = extreme(extreme(cells, columns, rows, reach, Math.min), columns, rows, reach, Math.max);
	const { level: grained, most } = grain(cells, spots, specks(grey, width, height, columns, rows, block), columns, rows, block, gap);
	for (let i = 0; i < dark.length; i++) dark[i] = Math.max(dark[i], grained[i]);
	const storm = isStorm(grey, width, height, dark, columns, block);
	for (let i = 0; i < dark.length; i++) {
		if (dark[i] < (grained[i] ? FAINT : storm ? GREY : SHADE)) dark[i] = 0;
		if (dark[i] < SOLID) continue;
		// Printed solid in the middle of a page is a picture or a label, not a copier's edge.
		const [x, y] = [(i % columns) / columns, Math.floor(i / columns) / rows];
		if (Math.min(x, y, 1 - x, 1 - y) > 0.08) dark[i] = 0;
	}
	return { dark, most, columns, rows, block, storm };
}

/**
 * The ink along the staves through each pixel: the mean of the stretch before it or of the one
 * after, whichever is less. So it is dark on a staff line, and not beside a note.
 */
function along(ink: Uint8Array, width: number, height: number, onSide: boolean): Uint8Array {
	const found = new Uint8Array(ink.length);
	const [lines, length, start, step] = onSide ? [width, height, 1, width] : [height, width, width, 1];
	const sums = new Uint32Array(length + 1);
	for (let line = 0; line < lines; line++) {
		for (let k = 0, i = line * start; k < length; k++, i += step) sums[k + 1] = sums[k] + ink[i];
		for (let k = STRETCH, i = line * start + STRETCH * step; k < length - STRETCH; k++, i += step) found[i] = Math.min(sums[k + 1] - sums[k + 1 - STRETCH], sums[k + STRETCH] - sums[k]) / STRETCH;
	}
	return found;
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
	const { gap, onSide } = staves(ink, width, height);
	const { dark, most, columns, rows, block, storm } = paper(grey, ink, width, height, gap);

	// The paper taken off, between the blocks' middles in even steps.
	const clean = other;
	const lines = storm ? along(ink, width, height, onSide) : null;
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
			// How far the paper itself reaches here.
			const darkest = Math.max(shade, most[Math.floor(y / block) * columns + Math.floor(x / block)]);
			const spread = storm ? Math.sqrt(darkest * (255 - darkest)) / 255 : 0;
			const reach = darkest + Math.max((INK * (255 - darkest)) / 255, STORM * spread);
			const inked = ink[i] >= reach || (lines !== null && darkest >= 1 && ink[i] > darkest && lines[i] >= darkest + STORM_ALONG * spread);
			// The last binary digit remembers whether dots of the paper itself may be left here.
			clean[i] = !inked ? 0 : storm && darkest >= 1 ? value | 1 : value & ~1;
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
	const veiled = dark.reduce((count, shade) => count + (shade >= SHADE && shade < SOLID ? 1 : 0), 0);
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
	return { width, height, bits: page, dirty: veiled > dark.length * VEILED || holes > drawn * GRAINY || gone > (drawn + gone) * DIRTY };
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
