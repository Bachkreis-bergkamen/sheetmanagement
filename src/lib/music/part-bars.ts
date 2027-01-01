import type { Picture, Strip } from './part-strip.ts';

/**
 * Takes the lines cut from a score apart into bars, so they can be set anew like a printed part:
 * an instrument's staff in a score is as wide as the busiest instrument needs, and breaks where
 * the score does. What is narrowed or widened is only ever a stretch of empty staff, never ink.
 */

/** A line as it will be printed: staff and kept words in one picture, the words close to the staff. */
export interface Inked {
	width: number;
	height: number;
	greys: Uint8Array;
	gap: number;
	/** The top and bottom staff line at each point across. */
	top: Float32Array;
	bottom: Float32Array;
	/** Where clef and key end. */
	head: number;
	bars: number[];
	/** 1 where a word stands, which must stay in one piece; 2 for a bar number. */
	words: Uint8Array;
}

/** A stretch across a line: ink, or nothing but the staff. */
export interface Run {
	from: number;
	to: number;
	empty: boolean;
}

export interface Bar {
	line: number;
	runs: Run[];
	/** The first bar of its line in the score. */
	first: boolean;
	/** The clef or key changes somewhere in its line: a new line can't start here, as it wouldn't be known which one holds. */
	stuck: boolean;
	/** The clef or key is another than in the line before: it has to start a new line. */
	breaks: boolean;
	/** A word reaches into it from the bar before. */
	glued: boolean;
}
export interface Rests {
	rest: number;
	/** The rehearsal letter or tempo they begin with. */
	over?: { line: number; from: number; to: number };
}
export type Item = Bar | Rests;

const DARK = 170;

/** Puts staff and kept words together. Words over the score's top staff come down to this one, as far as its notes let them. */
export function inked(strip: Strip): Inked {
	const { gap, width } = strip;
	const head = Math.round(strip.pad + strip.key * gap);
	const column = (x: number) => Math.max(0, Math.min(width - 1, Math.round(x)));
	const words = strip.words.filter((word) => word.kept).map((word) => ({ ...word }));
	const over = words.filter((word) => word.above);
	const numbers = new Set(over.filter((word) => word.x < head - gap * 2 && word.height <= gap * 1.5 && word.width <= gap * 3.5));
	for (const word of over) {
		// What stands over the clef belongs to the line's first bar, a letter over a barline to the bar it opens.
		const bar = strip.bars.find((x) => x > word.x && x < word.x + word.width && x - word.x < gap * 3 && x < width - gap * 4);
		const at = word.x < head ? head + gap * 0.3 : bar && bar + gap * 0.5;
		if (at) word.x = Math.min(Math.round(at), Math.max(0, width - word.width));
	}

	const groups: (typeof over)[] = [];
	for (const word of [...over].sort((a, b) => a.x - b.x)) {
		const last = groups.at(-1);
		const before = last?.at(-1);
		const level = before && Math.min(before.y + before.height, word.y + word.height) - Math.max(before.y, word.y) > Math.min(before.height, word.height) * 0.5;
		if (level && word.x - before.x - before.width < gap * 8) last!.push(word);
		else groups.push([word]);
	}
	/** The highest ink at each point so far. */
	const sky = Float32Array.from(strip.top);
	const raise = (piece: Picture) => {
		for (let x = 0; x < piece.width; x++) {
			let y = 0;
			while (y < piece.height && piece.greys[y * piece.width + x] >= DARK) y++;
			const at = piece.x + x;
			if (y < piece.height && at >= 0 && at < width) sky[at] = Math.min(sky[at], piece.y + y);
		}
	};
	raise(strip.staff);
	for (const word of words) if (!word.above) raise(word);
	let highest = Math.min(strip.staff.y, ...words.filter((word) => !word.above).map((word) => word.y));
	for (const group of groups.sort((a, b) => Math.max(...b.map((word) => word.y + word.height)) - Math.max(...a.map((word) => word.y + word.height)))) {
		const foot = Math.max(...group.map((word) => word.y + word.height));
		let lowest = Infinity;
		for (const word of group)
			for (let x = column(word.x - gap * 0.3); x <= column(word.x + word.width + gap * 0.3); x++) lowest = Math.min(lowest, sky[x] - gap * 0.5, strip.top[x] - gap * 0.9);
		for (const word of group) {
			word.y += Math.round(lowest - foot);
			highest = Math.min(highest, word.y);
			for (let x = column(word.x); x < column(word.x + word.width); x++) sky[x] = Math.min(sky[x], word.y);
		}
	}

	const shift = Math.max(0, -Math.floor(highest));
	const height = strip.height + shift;
	const greys = new Uint8Array(width * height).fill(255);
	const covered = new Uint8Array(width);
	for (const piece of [strip.staff, ...words])
		for (let y = 0; y < piece.height; y++) {
			const row = piece.y + y + shift;
			if (row < 0 || row >= height) continue;
			for (let x = Math.max(0, -piece.x); x < piece.width && piece.x + x < width; x++) {
				const i = row * width + piece.x + x;
				greys[i] = Math.min(greys[i], piece.greys[y * piece.width + x]);
			}
		}
	for (const word of words) covered.fill(numbers.has(word) ? 2 : 1, Math.max(0, word.x - Math.round(gap * 0.3)), word.x + word.width + Math.round(gap * 0.3));
	const line: Inked = { width, height, greys, gap, top: strip.top.map((y) => y + shift), bottom: strip.bottom.map((y) => y + shift), head, bars: strip.bars, words: covered };
	wipeStaff(line);
	return line;
}

/** Takes the scan's staff lines out: clean ones are drawn instead. Whatever is thicker than a line stays, and the edge of a hollow note that lies on one. */
function wipeStaff(line: Inked) {
	const { greys, width, height, gap, top, bottom } = line;
	const slack = Math.max(1.5, gap * 0.2);
	// How thick the scan's lines are: most of what lies on the middle one is the line alone.
	const thick: number[] = [];
	for (let x = 0; x < width; x += 3) {
		const middle = Math.round((top[x] + bottom[x]) / 2);
		let [from, to] = [middle, middle];
		while (from > 0 && greys[(from - 1) * width + x] < DARK) from--;
		while (to + 1 < height && greys[(to + 1) * width + x] < DARK) to++;
		if (to > from) thick.push(to - from + 1);
	}
	const usual = thick.sort((a, b) => a - b)[Math.floor(thick.length * 0.4)] ?? 0;
	const most = Math.min(gap * 0.45, Math.max(3, gap * 0.3, usual * 1.4));
	/** Which line a point is part of, from 1. */
	const lines = new Uint8Array(greys.length);
	for (let x = 0; x < width; x++) {
		const space = (bottom[x] - top[x]) / 4;
		for (let n = 0; n < 5; n++) {
			const middle = top[x] + n * space;
			for (let y = Math.max(0, Math.round(middle - slack)); y <= Math.min(height - 1, middle + slack); y++) {
				if (greys[y * width + x] >= DARK) continue;
				let [from, to] = [y, y];
				while (from > 0 && greys[(from - 1) * width + x] < DARK) from--;
				while (to + 1 < height && greys[(to + 1) * width + x] < DARK) to++;
				if (to - from + 1 <= most && Math.abs((from + to) / 2 - middle) <= slack) for (let row = from; row <= to; row++) lines[row * width + x] = n + 1;
				y = to;
			}
		}
	}
	const sign = new Uint8Array(greys.length);
	for (let i = 0; i < greys.length; i++) sign[i] = greys[i] < DARK && !lines[i] ? 1 : 0;
	const near = Math.round(gap * 1.1);
	for (let n = 0; n < 5; n++) {
		/** Whether a sign stands close to this line here. */
		const beside = new Uint8Array(width);
		for (let x = 0; x < width; x++) {
			const middle = top[x] + (n * (bottom[x] - top[x])) / 4;
			for (let y = Math.max(0, Math.round(middle - gap * 0.45)); y <= Math.min(height - 1, middle + gap * 0.45) && !beside[x]; y++) beside[x] = sign[y * width + x];
		}
		let left = -Infinity;
		const right = new Float64Array(width + 1).fill(Infinity);
		for (let x = width - 1; x >= 0; x--) right[x] = beside[x] ? x : right[x + 1];
		for (let x = 0; x < width; x++) {
			if (beside[x]) left = x;
			if (right[x] - left <= near) continue;
			for (let y = 0; y < height; y++)
				if (lines[y * width + x] === n + 1) for (let row = Math.max(0, y - 2); row <= Math.min(height - 1, y + 2); row++) if (!sign[row * width + x]) greys[row * width + x] = 255;
		}
	}
	dusted(line);
}

/** Wipes specks smaller than any sign, and scraps of the scan's staff lines. The dots of words stay. */
function dusted({ greys, width, height, gap, top, bottom, words }: Inked) {
	const seen = new Uint8Array(greys.length);
	for (let start = 0; start < greys.length; start++) {
		if (seen[start] || greys[start] >= DARK) continue;
		const points = [start];
		seen[start] = 1;
		let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
		for (const point of points) {
			const x = point % width;
			const y = (point - x) / width;
			[x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
			for (let dy = -1; dy <= 1; dy++)
				for (let dx = -1; dx <= 1; dx++) {
					const [nx, ny] = [x + dx, y + dy];
					const next = ny * width + nx;
					if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen[next] || greys[next] >= DARK) continue;
					seen[next] = 1;
					points.push(next);
				}
		}
		const speck = Math.max(x1 - x0, y1 - y0) < gap * 0.25;
		const space = (bottom[x0] - top[x0]) / 4;
		const place = ((y0 + y1) / 2 - top[x0]) / space;
		const scrap = y1 - y0 < gap * 0.35 && x1 - x0 < gap * 1.5 && place > -0.3 && place < 4.3 && Math.abs(place - Math.round(place)) < 0.25;
		if (!words[x0] && (speck || scrap)) for (let y = Math.max(0, y0 - 1); y <= Math.min(height - 1, y1 + 1); y++) greys.fill(255, y * width + Math.max(0, x0 - 1), y * width + Math.min(width, x1 + 2));
	}
}

/** The rows of a column with ink. */
function inkAt({ greys, width, height }: Inked, x: number): number[] {
	const found: number[] = [];
	for (let y = 0; y < height; y++) if (greys[y * width + x] < DARK) found.push(y);
	return found;
}

/** Ink and empty staff in turn between two points. What is narrower than a hollow note's inside counts as ink. */
function runsOf(busy: Uint8Array, from: number, to: number, narrow: number): Run[] {
	const runs: Run[] = [];
	const add = (run: Run) => {
		const last = runs.at(-1);
		if (last?.empty === run.empty) last.to = run.to;
		else runs.push(run);
	};
	for (let x = from; x < to; ) {
		let end = x + 1;
		while (end < to && busy[end] === busy[x]) end++;
		add({ from: x, to: end, empty: !busy[x] && (end - x >= narrow || x === from || end === to) });
		x = end;
	}
	return runs;
}

/** Whether ink at this height is what was left of a staff line. */
const onLine = (place: number) => place > -0.3 && place < 4.3 && Math.abs(place - Math.round(place)) < 0.2;

/**
 * Whether a bar holds nothing but the rest for a whole bar: one small filled block hanging from
 * the second line. A letter or tempo may stand over it, beside the block.
 */
function restIn(line: Inked, ink: number[][], from: number, to: number): { over?: Rests['over'] } | null {
	const { gap } = line;
	// Its barlines are not looked at.
	const [left, right] = [from + Math.round(gap * 0.4), to - Math.round(gap * 0.9)];
	if (right - left < gap * 3) return null;
	let [x0, x1, points] = [Infinity, -Infinity, 0];
	let [word0, word1] = [Infinity, -Infinity];
	let stray = 0;
	for (let x = left; x < right; x++) {
		const space = (line.bottom[x] - line.top[x]) / 4;
		let places = ink[x].map((y) => (y - line.top[x]) / space).filter((place) => !onLine(place));
		if (line.words[x]) {
			// Under the staff stands no letter but a sign for this instrument.
			if (places.some((place) => place > 4)) return null;
			places = places.filter((place) => place > -0.3);
			if (line.words[x] === 1) [word0, word1] = [Math.min(word0, x), x];
		}
		if (places.length <= Math.max(1, gap * 0.08)) continue;
		if (places[0] < 0.9 || places.at(-1)! > 1.85) {
			// Dust, as long as it stays little.
			if (places.length > gap * 0.3 || ++stray > gap * 0.4) return null;
			continue;
		}
		[x0, x1] = [Math.min(x0, x), x];
		points += places.length;
	}
	const wide = x1 - x0 + 1;
	const middle = (x0 + x1) / 2;
	if (!(wide >= gap * 0.7 && wide <= gap * 2.3 && points >= wide * gap * 0.12 && middle > left + (right - left) * 0.2 && middle < left + (right - left) * 0.8)) return null;
	if (word1 < 0) return {};
	while (word0 > from && line.words[word0 - 1] === 1) word0--;
	return word1 < x0 && word0 < from + gap * 3 ? { over: { line: -1, from: word0, to: word1 + 1 } } : null;
}

/** How much clef and key of two lines differ, in squares of a gap: signs of one that the other doesn't have at that place. */
function differ(a: Inked, b: Inked): number {
	const points = (line: Inked) => {
		const found = new Set<number>();
		const CELL = 0.1;
		// The line before the clef isn't part of it.
		let start = 0;
		for (let x = 0; x < line.gap * 1.4; x++) if (inkAt(line, x).length > (line.bottom[x] - line.top[x]) * 0.8) start = x + 1;
		for (let x = start; x < line.head; x++) {
			const space = (line.bottom[x] - line.top[x]) / 4;
			for (const y of inkAt(line, x)) {
				const row = Math.round((y - line.top[x]) / space / CELL);
				if (row < -20 || row > 60 || onLine(row * CELL)) continue;
				found.add((row + 100) * 1000 + Math.round(x / space / CELL));
			}
		}
		return found;
	};
	const [first, second] = [points(a), points(b)];
	const lacking = (from: Set<number>, other: Set<number>, shift: number) => {
		let missing = 0;
		for (const point of from) {
			let near = false;
			for (let dy = -3; dy <= 3 && !near; dy++) for (let dx = -3; dx <= 3 && !near; dx++) near = other.has(point + shift + dy * 1000 + dx);
			if (!near) missing++;
		}
		return missing * 0.01;
	};
	// A line may begin a little further left than another.
	let least = Infinity;
	for (let shift = -9; shift <= 9 && least > 0.02; shift += 3) least = Math.min(least, Math.max(lacking(first, second, shift), lacking(second, first, -shift)));
	return least;
}
/** A flat is about 0.6 of these. */
const CHANGED = 0.25;

/** The part as bars and rests, several bars of rest in a row as one. */
export function itemsOf(lines: (Inked | Rests)[]): Item[] {
	const items: Item[] = [];
	const rest = (bars: number, over?: Rests['over']) => {
		const last = items.at(-1);
		if (last && 'rest' in last && !over) last.rest += bars;
		else items.push(over ? { rest: bars, over } : { rest: bars });
	};
	const heads = lines.flatMap((line, i) => ('rest' in line ? [] : [i]));
	const changes = new Set(heads.filter((i, n) => n && differ(lines[heads[n - 1]] as Inked, lines[i] as Inked) > CHANGED));
	lines.forEach((line, i) => {
		if ('rest' in line) return rest(line.rest);
		const { gap } = line;
		const ink = Array.from({ length: line.width }, (_, x) => inkAt(line, x));
		const busy = Uint8Array.from(ink, (rows, x) => (line.words[x] || rows.length > Math.max(1, gap * 0.08) ? 1 : 0));
		const ends = line.bars.filter((x) => x > line.head + gap * 2).map((x) => {
			// Past the whole barline, which may lean.
			let to = Math.round(x) + 2;
			while (to < line.width && to < x + gap * 0.7 && ink[to].length > gap * 0.8) to++;
			return Math.min(line.width, to);
		});
		let end = line.width;
		while (end > line.head && !busy[end - 1]) end--;
		// A new key or clef announced after the last barline, or a bar whose barline wasn't found.
		if (!ends.length || end - ends.at(-1)! > gap * 4) ends.push(end);
		else ends[ends.length - 1] = Math.max(end, ends.at(-1)!);
		const next = heads[heads.indexOf(i) + 1];
		const stuck = next !== undefined && changes.has(next);
		let from = line.head;
		let first = true;
		for (const to of ends) {
			// Too narrow for a bar: the second line of a repeat.
			if (to - from < gap * 2 && !first) {
				const last = items.at(-1);
				if (last && 'runs' in last) {
					last.runs.push(...runsOf(busy, from, to, gap * 0.9));
					from = to;
					continue;
				}
			}
			const breaks = first && changes.has(i);
			const glued = !first && line.words[from - 1] === 1 && line.words[Math.min(line.width - 1, from + Math.round(gap))] === 1;
			const resting = !breaks && !stuck && !glued && !line.words[Math.min(line.width - 1, to)] && restIn(line, ink, from, to);
			if (resting) rest(1, resting.over && { ...resting.over, line: i });
			else items.push({ line: i, runs: runsOf(busy, from, to, gap * 0.9), first, stuck, breaks, glued });
			[from, first] = [to, false];
		}
	});
	return items;
}
