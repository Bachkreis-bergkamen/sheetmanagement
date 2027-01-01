import type { StaffShape } from './staff-lines.ts';

/**
 * Cuts one instrument's staff out of a score's system, with all that belongs to it: ledger notes,
 * dynamics and words between two staves go to the staff they touch or stand nearest to, the
 * barlines and brackets that run on to the neighbours don't come along. Nothing is read as music,
 * so no note can come out wrong. Plain numbers in and out, no canvas.
 */

/** The dark points of a page, one byte each. */
export interface Bits {
	bits: Uint8Array;
	width: number;
	height: number;
}

/** A piece of the page: which of its pixels belong to the staff. */
export interface Cut {
	x: number;
	y: number;
	width: number;
	height: number;
	mask: Uint8Array;
}

/** A word, dynamic or other sign that stands free between the staves: it can be taken out or put back by hand. */
export interface Loose extends Cut {
	/** Stands nearer to this staff than to its neighbour, or above the whole system. */
	kept: boolean;
	/** Tempo, rehearsal letters and bar numbers, which scores print only above their top staff. */
	above: boolean;
}

export interface StaffCut extends Cut {
	/** Between two staff lines. */
	gap: number;
	/** Where clef and key end, in gaps from the cut's left. */
	key: number;
	/** Where its barlines stand, from the cut's left, without the line it begins with. */
	bars: number[];
	/** The top and bottom staff line at each point across, from the cut's top. */
	top: Float32Array;
	bottom: Float32Array;
	loose: Loose[];
}

/** How far from the outermost staff a note, a word or a dynamic can stand, in gaps. */
const REACH = 7;
/** How far over the top staff a rehearsal letter begins: its own notes are under it. */
const OVER = 13;
/** What fits in this many gaps each way is dust. */
const DUST = 0.18;
/** Smaller signs (a staccato dot, a flat) stay with their note; only larger ones are asked about. */
const SMALL = 0.8;

/** The staff on a drawing of the page `factor` times as large. */
export const scaled = (staff: StaffShape, factor: number): StaffShape => ({
	left: staff.left * factor,
	right: staff.right * factor,
	gap: staff.gap * factor,
	tops: staff.tops.map((y) => y * factor),
	bottoms: staff.bottoms.map((y) => y * factor),
	stripWidth: staff.stripWidth * factor
});

/** A line's height at a point across the page, between the strips it was measured in. */
function at(values: number[], stripWidth: number, x: number): number {
	const place = Math.max(0, Math.min(values.length - 1, x / stripWidth - 0.5));
	const from = Math.floor(place);
	const to = Math.min(values.length - 1, from + 1);
	return values[from] + (values[to] - values[from]) * (place - from);
}
const topAt = (staff: StaffShape, x: number) => at(staff.tops, staff.stripWidth, x);
const bottomAt = (staff: StaffShape, x: number) => at(staff.bottoms, staff.stripWidth, x);

const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;

/**
 * The staff with its lines measured anew, closely. Finding the staves may take the next line for
 * the top one where a beam or ledger lines confuse it; set on new lines, its notes would then
 * stand a step too high or low. So the lines are followed from where most of the staff agrees,
 * and never jump.
 */
export function steadied({ bits, width, height }: Bits, staff: StaffShape): StaffShape {
	const tall = median(staff.tops.map((top, i) => staff.bottoms[i] - top));
	const space = tall / 4;
	const step = Math.max(8, Math.round(space * 4));
	const count = Math.ceil(width / step);
	const middles = staff.tops.map((_, i) => (i + 0.5) * staff.stripWidth);
	const inside = middles.flatMap((x, i) => (x >= staff.left && x <= staff.right ? [i] : []));
	const slopes = inside.flatMap((i) => inside.filter((j) => middles[j] - middles[i] > (staff.right - staff.left) / 4).map((j) => (staff.tops[j] - staff.tops[i]) / (middles[j] - middles[i])));
	const slope = median(slopes);
	const base = median(inside.map((i) => staff.tops[i] - slope * middles[i]));
	/** How much of five lines lies here if the top one is at `y`. */
	const fits = (at: number, y: number) => {
		let inked = 0;
		for (let x = Math.max(0, at * step); x < Math.min(width, (at + 1) * step); x += 2)
			for (let line = 0; line < 5; line++) {
				const row = Math.round(y + line * space);
				if (row >= 0 && row < height && bits[row * width + x]) inked++;
			}
		return inked;
	};
	/** The best place near `y`: the middle of the line, not its edge. */
	const near = (at: number, y: number, reach: number) => {
		let [most, sum, n] = [0, 0, 0];
		for (let off = -reach; off <= reach; off += 0.5) {
			const inked = fits(at, y + off);
			if (inked > most * 1.03) [most, sum, n] = [inked, y + off, 1];
			else if (inked >= most * 0.97 && inked) [sum, n] = [sum + y + off, n + 1];
		}
		return { y: n ? sum / n : y, share: most / (step / 2) / 5 };
	};
	const tops: number[] = Array.from({ length: count }, (_, at) => base + slope * (at + 0.5) * step);
	const [first, last] = [Math.max(0, Math.ceil(staff.left / step)), Math.min(count - 1, Math.floor(staff.right / step) - 1)];
	if (last > first) {
		const measured = Array.from({ length: last - first + 1 }, (_, i) => ({ at: first + i, ...near(first + i, tops[first + i], space * 0.35) }));
		const start = measured.reduce((best, each) => (each.share > best.share ? each : best)).at;
		tops[start] = measured[start - first].y;
		for (const way of [1, -1])
			for (let at = start + way; at >= first && at <= last; at += way) {
				const guess = tops[at - way] + slope * step * way;
				const found = near(at, guess, space * 0.2);
				tops[at] = found.share > 0.5 ? found.y : guess;
			}
		for (let at = 0; at < first; at++) tops[at] = tops[first] - slope * step * (first - at);
		for (let at = last + 1; at < count; at++) tops[at] = tops[last] + slope * step * (at - last);
	}
	// A single stretch that is off its neighbours follows them.
	const smooth = tops.map((top, i) => (i && i < count - 1 ? median([tops[i - 1], top, tops[i + 1]]) : top));
	return { ...staff, gap: space, tops: smooth, bottoms: smooth.map((top) => top + tall), stripWidth: step };
}

interface Blob {
	points: number[];
	x0: number;
	x1: number;
	y0: number;
	y1: number;
	upper: boolean;
	lower: boolean;
	/** How many of its points lie against a staff. */
	contact: number;
}

type Box = Pick<Blob, 'x0' | 'x1' | 'y0' | 'y1'>;

/** How far two boxes are apart. */
const apart = (a: Box, b: Box) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));

const around = (blobs: Box[]): Box => ({
	x0: Math.min(...blobs.map((blob) => blob.x0)),
	x1: Math.max(...blobs.map((blob) => blob.x1)),
	y0: Math.min(...blobs.map((blob) => blob.y0)),
	y1: Math.max(...blobs.map((blob) => blob.y1))
});

/** What stands together, decided together: the letters of a word, the dot of its i, a box and the letter in it. */
function words(blobs: Blob[], gap: number, space = 0.8): Blob[][] {
	const groups: Blob[][] = [];
	const together = (a: Blob, b: Blob) =>
		apart(a, b) < gap * 0.35 || (Math.max(a.x0 - b.x1, b.x0 - a.x1) < gap * space && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > Math.min(a.y1 - a.y0, b.y1 - b.y0) * 0.3);
	for (const blob of blobs) {
		const near = groups.filter((group) => group.some((each) => together(each, blob)));
		for (const group of near) groups.splice(groups.indexOf(group), 1);
		groups.push([...near.flat(), blob]);
	}
	return groups;
}

interface Zone {
	/** The page's pixels that belong to the staff above, and to the one below. */
	upper: number[];
	lower: number[];
	/** What stands free between them, word by word, and whose it seems to be. */
	free: { word: Blob[]; box: Box; side: 'upper' | 'lower'; scrap: boolean }[];
}

/** The space between two staves shared out; null where there is no staff on that side. */
function zone({ bits, width, height }: Bits, above: StaffShape | null, below: StaffShape | null, left: number, right: number): Zone {
	const gap = (above ?? below)!.gap;
	const line = Math.max(1, gap * 0.18);
	const from = new Int32Array(right - left);
	const to = new Int32Array(right - left);
	for (let x = left; x < right; x++) {
		const start = above ? bottomAt(above, x) + line : topAt(below!, x) - OVER * gap;
		const end = below ? topAt(below, x) - line : bottomAt(above!, x) + REACH * gap;
		from[x - left] = Math.max(0, Math.round(start));
		to[x - left] = Math.min(height, Math.round(end));
	}
	const open = new Set<number>();
	/** Ink that isn't yet part of a blob, and not a line running through from staff to staff. */
	const todo = new Uint8Array(bits.length);
	for (let x = left; x < right; x++) for (let y = from[x - left]; y < to[x - left]; y++) if (bits[y * width + x]) todo[y * width + x] = 1;
	if (above && below)
		for (let x = left + 1; x < right - 1; x++) {
			const [start, end] = [from[x - left], to[x - left]];
			let inked = 0;
			for (let y = start; y < end; y++) if (bits[y * width + x - 1] || bits[y * width + x] || bits[y * width + x + 1]) inked++;
			if (end - start > gap && inked >= (end - start) * 0.96) open.add(x);
		}
	const wide = Math.max(1, Math.round(gap * 0.12));
	for (const x of open) for (let near = Math.max(left, x - wide); near <= Math.min(right - 1, x + wide); near++) for (let y = from[near - left]; y < to[near - left]; y++) todo[y * width + near] = 0;

	const blobs: Blob[] = [];
	for (let x = left; x < right; x++)
		for (let y = from[x - left]; y < to[x - left]; y++) {
			if (!todo[y * width + x]) continue;
			const blob: Blob = { points: [], x0: x, x1: x, y0: y, y1: y, upper: false, lower: false, contact: 0 };
			const stack = [y * width + x];
			todo[stack[0]] = 0;
			while (stack.length) {
				const point = stack.pop()!;
				const px = point % width;
				const py = (point - px) / width;
				blob.points.push(point);
				blob.x0 = Math.min(blob.x0, px);
				blob.x1 = Math.max(blob.x1, px);
				blob.y0 = Math.min(blob.y0, py);
				blob.y1 = Math.max(blob.y1, py);
				const [high, low] = [!!above && py <= from[px - left] + 1, !!below && py >= to[px - left] - 2];
				blob.upper ||= high;
				blob.lower ||= low;
				if (high || low) blob.contact++;
				for (let dy = -1; dy <= 1; dy++)
					for (let dx = -1; dx <= 1; dx++) {
						const [nx, ny] = [px + dx, py + dy];
						if (nx < left || nx >= right || ny < from[nx - left] || ny >= to[nx - left]) continue;
						const next = ny * width + nx;
						if (todo[next]) {
							todo[next] = 0;
							stack.push(next);
						}
					}
			}
			// What the left edge cuts off is the end of a bracket.
			if (blob.x0 > left && Math.max(blob.x1 - blob.x0, blob.y1 - blob.y0) >= gap * DUST) blobs.push(blob);
		}

	/** The edge of something that stands further off, such as the page's foot, or a bit of a barline. */
	const scrap = (box: Box) => (!above && box.y0 <= from[box.x0 - left] + 1) || (!below && box.y1 >= to[box.x0 - left] - 2) || (box.x1 - box.x0 < gap * 0.35 && box.y1 - box.y0 > gap * 1.2);
	const found: Zone = { upper: [], lower: [], free: [] };
	const free = blobs.filter((blob) => !blob.upper && !blob.lower);
	// A letter whose tip reaches a staff ("mf" close above one) still belongs to its word.
	const letters = blobs.filter(
		(blob) =>
			blob.upper !== blob.lower &&
			blob.contact <= gap * 2.5 &&
			blob.y1 - blob.y0 <= gap * 2.5 &&
			blob.x1 - blob.x0 <= gap * 2 &&
			free.some((each) => each.y1 - each.y0 >= gap * 0.6 && Math.max(each.x0 - blob.x1, blob.x0 - each.x1) < gap * 0.4 && Math.min(each.y1, blob.y1) - Math.max(each.y0, blob.y0) > gap * 0.5)
	);
	const uppers = blobs.filter((blob) => blob.upper && !blob.lower && !letters.includes(blob));
	const lowers = blobs.filter((blob) => blob.lower && !blob.upper && !letters.includes(blob));
	for (const blob of uppers) for (const point of blob.points) found.upper.push(point);
	for (const blob of lowers) for (const point of blob.points) found.lower.push(point);
	// Notes of both staves that touch: each pixel to the staff it is nearer to.
	for (const blob of blobs.filter((each) => each.upper && each.lower))
		for (const point of blob.points) {
			const x = point % width;
			const y = (point - x) / width;
			(y - from[x - left] < to[x - left] - y ? found.upper : found.lower).push(point);
		}
	const standing = words([...free, ...letters], gap).map((word) => {
		const toUpper = above ? Math.min(...word.map((blob) => Math.min(blob.y0 - from[blob.x0 - left], ...uppers.map((each) => apart(blob, each))))) : Infinity;
		const toLower = below ? Math.min(...word.map((blob) => Math.min(to[blob.x0 - left] - blob.y1, ...lowers.map((each) => apart(blob, each))))) : Infinity;
		return { word, box: around(word), nearer: toUpper === toLower ? 0 : toUpper - toLower };
	});
	// "poco a poco cresc." belongs to one staff, whatever notes its words stand next to.
	const rows: (typeof standing)[] = [];
	for (const each of standing.sort((a, b) => a.box.x0 - b.box.x0)) {
		const tall = (box: Box) => (box.y1 - box.y0) / gap;
		const row = rows.find((list) => {
			const last = list.at(-1)!.box;
			return tall(last) < 2.2 && tall(each.box) < 2.2 && each.box.x0 - last.x1 < gap * 3.5 && Math.min(last.y1, each.box.y1) - Math.max(last.y0, each.box.y0) > Math.min(last.y1 - last.y0, each.box.y1 - each.box.y0) * 0.6;
		});
		if (row) row.push(each);
		else rows.push([each]);
	}
	for (const row of rows) for (const { word, box } of row) {
		const side = row.reduce((sum, each) => sum + each.nearer, 0) <= 0 ? 'upper' : 'lower';
		if (Math.max(box.x1 - box.x0, box.y1 - box.y0) >= gap * SMALL) found.free.push({ word, box, side, scrap: scrap(box) });
		else for (const blob of word) for (const point of blob.points) found[side].push(point);
	}
	return found;
}

/** The points as a piece of the page, with everything around them left out. */
function cutOf(points: Iterable<number>, page: Bits, box: { x0: number; x1: number; y0: number; y1: number }): Cut {
	const [x, y] = [Math.max(0, Math.floor(box.x0)), Math.max(0, Math.floor(box.y0))];
	const width = Math.min(page.width, Math.ceil(box.x1)) - x;
	const height = Math.min(page.height, Math.ceil(box.y1)) - y;
	const mask = new Uint8Array(width * height);
	for (const point of points) {
		const px = (point % page.width) - x;
		const py = Math.floor(point / page.width) - y;
		if (px >= 0 && py >= 0 && px < width && py < height) mask[py * width + px] = 1;
	}
	return { x, y, width, height, mask };
}

/** How much of the way from the staff's top line to its bottom line is inked here. */
function crossing({ bits, width }: Bits, staff: StaffShape, x: number): number {
	const from = Math.round(topAt(staff, x));
	const to = Math.round(bottomAt(staff, x));
	let inked = 0;
	for (let y = from; y <= to; y++) if (bits[y * width + x - 1] || bits[y * width + x] || bits[y * width + x + 1]) inked++;
	return inked / (to - from + 1);
}
const crossed = (page: Bits, staff: StaffShape, x: number) => crossing(page, staff, x) >= 0.95;

/** How far the barlines lean, across for each point down, that is tried. */
const LEANS = Array.from({ length: 61 }, (_, i) => (i - 30) * 0.002);

/**
 * The barlines of a system: lines across most of its staves at one place, which no stem or chord
 * is, as staff `index` has them. They may lean, and be printed badly in some of the staves.
 * Without the one it begins with.
 */
export function barlines(page: Bits, system: StaffShape[], index = 0): number[] {
	const { gap } = system[index];
	// A staff found too short doesn't shorten the others.
	const left = Math.max(1, Math.round(median(system.map((staff) => staff.left))));
	const right = Math.min(page.width - 1, Math.round(median(system.map((staff) => staff.right)) + gap * 0.5));
	const lines = system.map((staff) => Uint8Array.from({ length: Math.max(0, right - left) }, (_, x) => (crossing(page, staff, Math.min(left + x, page.width - 2)) >= 0.86 ? 1 : 0)));
	// What is broader than the thickest barline is a sign.
	for (const line of lines)
		for (let x = 0; x < line.length; x++) {
			let end = x;
			while (line[end]) end++;
			if (end - x > gap * 0.9) line.fill(0, x, end);
			x = Math.max(x, end);
		}
	const middle = (staff: StaffShape) => (staff.tops[0] + staff.bottoms[0]) / 2;
	const slack = Math.max(1, Math.round(gap * 0.25));
	const needed = system.length < 5 ? system.length : Math.ceil(system.length * 0.6);
	let best = { sum: -1, votes: new Uint8Array(0), lean: 0 };
	for (const lean of LEANS) {
		const votes = new Uint8Array(Math.max(0, right - left));
		lines.forEach((line, i) => {
			const off = Math.round((middle(system[i]) - middle(system[index])) * lean);
			for (let x = 0; x < votes.length; x++) for (let near = -slack; near <= slack; near++)
					if (line[x + off + near]) {
						votes[x]++;
						break;
					}
		});
		const sum = votes.reduce((all, each) => all + (each >= needed ? each * each : 0), 0) + (lean ? 0 : 0.5);
		if (sum > best.sum) best = { sum, votes, lean };
	}
	/** Whether the staff itself has a line here: where all play the same, their stems stand in a row too. */
	const own = (x: number) => {
		for (let near = -slack; near <= slack; near++) if (crossing(page, system[index], Math.max(1, Math.min(page.width - 2, x + near))) >= 0.7) return true;
		return false;
	};
	/** Between how many staves the line goes on here, as barlines do in most scores and stems or a time never do. */
	const joins = (x: number) =>
		system.slice(1).filter((below, i) => {
			const above = system[i];
			const at = Math.round(x + ((middle(above) + middle(below)) / 2 - middle(system[index])) * best.lean);
			const [from, to] = [Math.round(bottomAt(above, at) + gap * 0.3), Math.round(topAt(below, at) - gap * 0.3)];
			for (let near = at - slack; near <= at + slack; near++) {
				if (near < 1 || near > page.width - 2) continue;
				let inked = 0;
				for (let y = from; y < to; y++) if (page.bits[y * page.width + near - 1] || page.bits[y * page.width + near] || page.bits[y * page.width + near + 1]) inked++;
				if (to > from && inked >= (to - from) * 0.6) return true;
			}
			return false;
		}).length;
	const places: { x: number; joined: boolean }[] = [];
	for (let i = Math.round(gap * 3); i < best.votes.length; i++) {
		if (best.votes[i] < needed) continue;
		let end = i;
		while (best.votes[end + 1] >= needed) end++;
		const x = left + ((i + end) >> 1);
		i = end;
		if (best.votes[x - left] < system.length * 0.85 && !own(x)) continue;
		places.push({ x, joined: joins(x) >= Math.max(1, (system.length - 1) * 0.3) });
	}
	const found: number[] = [];
	for (const { x, joined } of places) {
		if (!joined && places.some((place) => place.joined)) continue;
		// The two lines of a double bar are one.
		if (x - (found.at(-1) ?? -Infinity) > gap * 1.5) found.push(x);
		else found[found.length - 1] = x;
	}
	return found;
}

/**
 * Where clef and key end, in gaps from the staff's left. After the clef comes a tight group of
 * signs between two and three and a bit gaps high, the key, or a note, which is not part of it.
 */
function keyEnd({ bits, width }: Bits, staff: StaffShape, left: number): number {
	const { gap } = staff;
	/** From the topmost to the lowest ink at a point, staff lines left out. */
	const tall = (x: number) => {
		const [top, bottom] = [topAt(staff, x), bottomAt(staff, x)];
		let first = Infinity;
		let last = -Infinity;
		for (let y = Math.max(0, Math.round(top - gap * 1.6)); y <= bottom + gap; y++) {
			const line = Math.round((y - top) / gap);
			if (line >= 0 && line <= 4 && Math.abs(y - top - line * gap) <= Math.max(1.5, gap * 0.22)) continue;
			if (!bits[y * width + x]) continue;
			first = Math.min(first, y);
			last = y;
		}
		return last - first;
	};
	const inked = (x: number) => tall(x) >= gap * 0.15;
	const end = left + gap * 14;
	let x = Math.round(left + gap * 2);
	const skip = (while_: (x: number) => boolean) => {
		while (x < end && while_(x)) x++;
	};
	// To the end of the clef: ink with no more than the space before a bass clef's dots in it.
	let clef = x;
	for (; x < left + gap * 5 && x - clef < gap * 0.35; x++) if (inked(x)) clef = x;
	skip((at) => !inked(at));
	let key = clef;
	if (x - clef <= gap * 1.9) {
		const start = x;
		let highest = 0;
		let last = x;
		for (; x < end && x - last < gap * 0.7; x++) {
			const height = tall(x);
			if (height < gap * 0.15) continue;
			last = x;
			highest = Math.max(highest, height);
		}
		if (highest >= gap * 1.7 && highest <= gap * 3.3 && last - start <= gap * 8.5) key = last;
	}
	return (key - left) / gap + 0.35;
}

/**
 * The keys of all lines of a part, put right by each other: what one line alone shows is more
 * likely a rest that looked like a sharp than a new key, which would stay for the next line.
 */
export function settledKeys(keys: number[]): number[] {
	const same = (a: number | undefined, b: number | undefined) => a !== undefined && b !== undefined && Math.abs(a - b) < 0.5;
	const settled = keys.map((key, i) => same(key, keys[i - 1]) || same(key, keys[i + 1]));
	if (!settled.some(Boolean)) return keys.map(() => Math.min(...keys));
	return keys.map((key, i) => {
		for (let away = 0; away < keys.length; away++) for (const at of [i - away, i + away]) if (settled[at]) return keys[at];
		return key;
	});
}

/**
 * Percussion on a single line between two staves: no staff to be found, but what stands on it
 * belongs to neither neighbour. Each comes as a staff as thin as its line.
 */
export function singleLines({ bits, width }: Bits, above: StaffShape, below: StaffShape): StaffShape[] {
	const { gap } = above;
	const [left, right] = [Math.round(Math.max(above.left, below.left) + gap * 2), Math.round(Math.min(above.right, below.right) - gap)];
	const space = topAt(below, (left + right) / 2) - bottomAt(above, (left + right) / 2);
	if (space < gap * 7 || right - left < gap * 20) return [];
	const found: { off: number; inked: number }[] = [];
	for (let off = gap * 2; off < space - gap * 2; off++) {
		let inked = 0;
		for (let x = left; x < right; x += 2) {
			const y = Math.round(bottomAt(above, x) + off * ((topAt(below, x) - bottomAt(above, x)) / space));
			if (bits[(y - 1) * width + x] || bits[y * width + x] || bits[(y + 1) * width + x]) inked++;
		}
		const share = (inked * 2) / (right - left);
		const last = found.at(-1);
		if (share < 0.7) continue;
		if (!last || off - last.off > gap) found.push({ off, inked: share });
		else if (share > last.inked) found[found.length - 1] = { off, inked: share };
	}
	return found.map(({ off }) => {
		const lines = above.bottoms.map((y, i) => y + off * ((topAt(below, (i + 0.5) * above.stripWidth) - y) / space));
		return { ...above, tops: lines.map((y) => y - gap * 0.3), bottoms: lines.map((y) => y + gap * 0.3) };
	});
}

/** The line a system begins with: brackets left of it belong to the score only. */
function systemLine(page: Bits, system: StaffShape[], staff: StaffShape): number {
	const { gap, left } = staff;
	const needed = Math.max(2, Math.ceil(system.length * 0.8));
	let found = left;
	if (system.length > 1)
		for (let x = Math.max(1, Math.round(left)); x < left + gap * 2.5; x++) {
			if (system.filter((each) => crossed(page, each, x)).length >= needed) found = x;
		}
	// The line itself, not only its right edge.
	return Math.max(1, Math.round(found - gap * 0.3));
}

/**
 * Staff `index` of `system` cut out. `before` and `after`: the staves next to the system on the
 * page, if any, so nothing of theirs comes along.
 */
export function cutStaff(page: Bits, system: StaffShape[], index: number, before: StaffShape | null = null, after: StaffShape | null = null): StaffCut {
	const staff = system[index];
	const { gap } = staff;
	const left = systemLine(page, system, staff);
	const right = Math.min(page.width - 1, Math.round(staff.right + gap * 0.4));
	const [above, below] = [system[index - 1] ?? before, system[index + 1] ?? after];
	const over = zone(page, (index && singleLines(page, above!, staff).at(-1)) || above, staff, left, right);
	const under = zone(page, staff, (system[index + 1] && singleLines(page, staff, below!)[0]) || below, left, right);

	const points: number[] = [...over.lower, ...under.upper];
	const line = Math.max(1, gap * 0.18);
	for (let x = left; x < right; x++)
		for (let y = Math.max(0, Math.round(topAt(staff, x) - line)); y < Math.min(page.height, Math.round(bottomAt(staff, x) + line)); y++) if (page.bits[y * page.width + x]) points.push(y * page.width + x);
	let y0 = Infinity;
	let y1 = -Infinity;
	for (const point of points) {
		const y = Math.floor(point / page.width);
		if (y < y0) y0 = y;
		if (y > y1) y1 = y;
	}
	const pieceOf = (word: Blob[], box: Box): Cut =>
		cutOf(
			word.flatMap((blob) => blob.points),
			page,
			{ x0: box.x0, x1: box.x1 + 1, y0: box.y0, y1: box.y1 + 1 }
		);
	const cut = cutOf(points, page, { x0: left, x1: right, y0, y1: y1 + 1 });
	// The same dynamic over and under the staff: they stand under theirs, so the upper one is the neighbour's.
	const unders = under.free.filter(({ side }) => side === 'upper');
	return {
		...cut,
		top: Float32Array.from({ length: cut.width }, (_, x) => topAt(staff, cut.x + x) - cut.y),
		bottom: Float32Array.from({ length: cut.width }, (_, x) => bottomAt(staff, cut.x + x) - cut.y),
		gap,
		key: keyEnd(page, staff, left),
		bars: barlines(page, system, index).map((x) => x - left),
		loose: [
			...over.free.map(({ word, box, side, scrap }) => ({ ...pieceOf(word, box), kept: !scrap && side === 'lower' && !unders.some((own) => same(own.box, box, gap)), above: false })),
			...under.free.map(({ word, box, side, scrap }) => ({ ...pieceOf(word, box), kept: !scrap && side === 'upper', above: false })),
			...(index ? aboveOf(zone(page, before, system[0], Math.max(1, Math.round(left - gap * 3)), right), system[0], page.width).map(({ word, box, text }) => ({ ...pieceOf(word, box), kept: text && !over.free.some((own) => own.side === 'lower' && same(own.box, box, gap)), above: true })) : [])
		]
	};
}

/** The same word over two staves ("ten."): each has its own. */
const same = (a: Box, b: Box, gap: number) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0 && Math.abs(a.x0 - b.x0) < gap * 3 && Math.abs(a.x1 - b.x1) < gap * 3 && Math.abs(a.x1 - a.x0 - b.x1 + b.x0) < gap * 1.5 && Math.abs(a.y1 - a.y0 - b.y1 + b.y0) < gap * 0.8;

/** Whether a sign has a straight edge on all four sides: a box with its letter touching it. */
function framed({ points, x0, x1, y0, y1 }: Blob, pageWidth: number): boolean {
	const near = Math.max(2, (x1 - x0) * 0.12);
	const sides = [new Set<number>(), new Set<number>(), new Set<number>(), new Set<number>()];
	for (const point of points) {
		const x = point % pageWidth;
		const y = Math.floor(point / pageWidth);
		if (x - x0 <= near) sides[0].add(y);
		if (x1 - x <= near) sides[1].add(y);
		if (y - y0 <= near) sides[2].add(x);
		if (y1 - y <= near) sides[3].add(x);
	}
	return sides.every((side, i) => side.size >= (i < 2 ? y1 - y0 : x1 - x0) * 0.85);
}

/** Whether signs over the top staff are writing: a letter or number in its box, a word, a bar number, a segno; not the top instrument's own notes and accents. */
function written(word: Blob[], box: Box, top: StaffShape, pageWidth: number): boolean {
	const { gap } = top;
	const wide = (blob: Box) => (blob.x1 - blob.x0) / gap;
	const tall = (blob: Box) => (blob.y1 - blob.y0) / gap;
	if (word.some((frame) => wide(frame) >= 1.6 && tall(frame) >= 1.6 && tall(frame) < 6 && word.some((each) => each !== frame && tall(each) > 0.5 && each.x0 > frame.x0 && each.x1 < frame.x1 && each.y0 > frame.y0 && each.y1 < frame.y1))) return true;
	if (word.some((blob) => tall(blob) >= 1.6 && tall(blob) < 6 && wide(blob) >= 1.6 && framed(blob, pageWidth))) return true;
	const letters = word.filter((blob) => tall(blob) >= 0.5 && tall(blob) <= 2.6 && wide(blob) <= 2.6).sort((a, b) => a.x0 - b.x0);
	if (letters.length >= 2 && letters.length >= word.length * 0.4) {
		const close = letters.filter((blob, i) => i && blob.x0 - letters[i - 1].x1 < gap * 0.75 && Math.min(blob.y1, letters[i - 1].y1) - Math.max(blob.y0, letters[i - 1].y0) > gap * 0.3).length;
		if (close >= 2 && letters.some((blob) => tall(blob) >= 0.9)) return true;
	}
	if (box.x0 < top.left + gap * 2 && tall(box) >= 0.8 && tall(box) <= 2.2 && wide(box) <= 4) return true;
	if (wide(box) < 1.7 || wide(box) > 2.8 || tall(box) < 1.9 || tall(box) > 3.2) return false;
	// A segno or coda has ink in all its corners, a small note has none where its flag isn't.
	const corners = [0, 0, 0, 0];
	for (const blob of word)
		for (const point of blob.points) corners[(point % pageWidth > (box.x0 + box.x1) / 2 ? 1 : 0) + (point / pageWidth > (box.y0 + box.y1) / 2 ? 2 : 0)]++;
	return Math.min(...corners) > corners.reduce((a, b) => a + b) * 0.14;
}

/** From above the top staff: words, letters and numbers first of all, not the top instrument's own dots and slurs. */
function aboveOf({ free }: Zone, top: StaffShape, pageWidth: number) {
	const { gap } = top;
	return words(
		free.filter(({ side }) => side === 'lower').flatMap(({ word }) => word),
		gap,
		2.5
	)
		.map((word) => ({ word, box: around(word) }))
		.filter(({ word, box }) => {
			const line = topAt(top, box.x0);
			return box.y1 - box.y0 >= gap && box.y0 < line - gap * 1.3 && box.y1 > line - gap * REACH * 0.95 && !word.some((blob) => blob.x1 - blob.x0 > gap * 8);
		})
		.map(({ word, box }) => ({ word, box, text: written(word, box, top, pageWidth) }));
}
