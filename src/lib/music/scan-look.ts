/**
 * How a scanned page of music lies (#455): turned onto its side, a few degrees crooked, or with
 * the music off centre. Measured on the staff lines, which run straight across a page that lies
 * right: seen from exactly along them, all their ink falls into a few rows. Plain numbers in and
 * out, no canvas, so it runs in tests as in the browser.
 */

/** A page's dark points, in pixels from the top left. */
export interface Ink {
	width: number;
	height: number;
	xs: Uint16Array;
	ys: Uint16Array;
}

/** Quarter turns clockwise, in degrees. */
export type Turn = 0 | 90 | 180 | 270;

export interface PageLook {
	/** The turn that puts the page upright. A page standing on its head can't be told by its lines: 0. */
	turn: Turn;
	/** Then the degrees clockwise that make the staves level. */
	angle: number;
	/** Whether staff lines were found; without them turn and angle are 0. */
	staves: boolean;
}

/** Parts of the page's width and height, 0 to 1, y down. */
export interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/** Scans lie at most this crooked; more is a photo or a drawing. */
export const MAX_ANGLE = 6;
/** By hand a page can be turned further, for the few that lie worse. */
export const MAX_HAND_ANGLE = 15;
/** Less than this nobody sees, and turning a page for it isn't worth it. */
export const MIN_ANGLE = 0.3;
/** More ink than this is a photo or a black page, not music. */
const MOST_INK = 0.35;
/** A page has at least a staff: this many lines, each across this much of the music's width. */
const LINES = 5;
const LINE_REACH = 0.45;

const RAD = Math.PI / 180;

/** Between dark and light, where the two groups of grey values part best (Otsu), kept off the extremes. */
function threshold(greys: Uint8Array): number {
	const counts = new Float64Array(256);
	for (const grey of greys) counts[grey]++;
	let sum = 0;
	for (let i = 0; i < 256; i++) sum += i * counts[i];
	let dark = 0;
	let darkSum = 0;
	let best = 0;
	let at = 128;
	for (let i = 0; i < 256; i++) {
		dark += counts[i];
		darkSum += i * counts[i];
		const light = greys.length - dark;
		if (!dark || !light) continue;
		const between = dark * light * (darkSum / dark - (sum - darkSum) / light) ** 2;
		if (between > best) {
			best = between;
			at = i;
		}
	}
	return Math.min(200, Math.max(90, at));
}

/** The dark points of a page drawn as RGBA pixels, without the black edges a scanner leaves around the paper. */
export function inkOf(rgba: Uint8ClampedArray, width: number, height: number): Ink {
	const greys = new Uint8Array(width * height);
	for (let i = 0; i < greys.length; i++) greys[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
	const limit = threshold(greys);
	const columns = new Uint32Array(width);
	const rows = new Uint32Array(height);
	for (let y = 0, i = 0; y < height; y++)
		for (let x = 0; x < width; x++, i++)
			if (greys[i] <= limit) {
				columns[x]++;
				rows[y]++;
			}
	// From each side inwards while it is mostly black.
	const edge = (counts: Uint32Array, across: number) => {
		let from = 0;
		let to = counts.length;
		while (from < counts.length / 5 && counts[from] > across / 2) from++;
		while (to > (counts.length * 4) / 5 && counts[to - 1] > across / 2) to--;
		return [from, to];
	};
	const [left, right] = edge(columns, height);
	const [top, bottom] = edge(rows, width);
	const xs: number[] = [];
	const ys: number[] = [];
	for (let y = top; y < bottom; y++)
		for (let x = left; x < right; x++)
			if (greys[y * width + x] <= limit) {
				xs.push(x);
				ys.push(y);
			}
	return { width, height, xs: Uint16Array.from(xs), ys: Uint16Array.from(ys) };
}

/** The ink per row, looking along lines that fall by `angle` degrees from left to right. */
function profile(along: Uint16Array, across: Uint16Array, reach: number, size: number, angle: number): Uint32Array {
	const slope = Math.tan(angle * RAD);
	const shift = Math.ceil(reach * Math.abs(slope));
	const rows = new Uint32Array(size + 2 * shift + 1);
	for (let i = 0; i < along.length; i++) rows[Math.round(across[i] - along[i] * slope) + shift]++;
	return rows;
}

/** How much the ink gathers in few rows. */
const gathered = (rows: Uint32Array) => {
	let sum = 0;
	for (const row of rows) sum += row * row;
	return sum;
};

/** The fall of the lines running along one direction, how clear it is, and how many lines there are. */
function level(along: Uint16Array, across: Uint16Array, reach: number, size: number) {
	const at = (angle: number) => gathered(profile(along, across, reach, size, angle));
	let best = { angle: 0, score: at(0) };
	const search = (from: number, to: number, step: number) => {
		for (let angle = from; angle <= to + step / 2; angle += step) {
			const score = at(angle);
			if (score > best.score) best = { angle, score };
		}
	};
	// Coarse first, then around the best: fine enough that a line stays within a pixel or two.
	search(-MAX_ANGLE, MAX_ANGLE, 0.25);
	search(best.angle - 0.2, best.angle + 0.2, 0.05);
	const rows = profile(along, across, reach, size, best.angle);
	let from = Infinity;
	let to = -Infinity;
	for (const x of along) {
		if (x < from) from = x;
		if (x > to) to = x;
	}
	const long = (to - from) * LINE_REACH;
	// A line may be spread over two rows, or be several rows thick: each run of rows counts once.
	let lines = 0;
	let inLine = false;
	for (let i = 1; i < rows.length; i++) {
		const full = rows[i] + rows[i - 1] >= long;
		if (full && !inLine) lines++;
		inLine = full;
	}
	return { ...best, lines, rows };
}

/**
 * On a page lying on its side: whether the staves begin at the end of the axis (true) or at its
 * start. Every staff begins with a clef and often a key, so that end has more ink on it.
 */
function beginsAtEnd(along: Uint16Array): boolean {
	const sorted = Uint16Array.from(along).sort();
	const from = sorted[Math.floor(sorted.length * 0.005)];
	const to = sorted[Math.floor(sorted.length * 0.995)];
	const part = (to - from) * 0.07;
	let start = 0;
	let end = 0;
	for (const x of along) {
		if (x >= from && x < from + part) start++;
		else if (x > to - part && x <= to) end++;
	}
	return end > start;
}

/** How the page lies, from its ink. */
export function lookAt(ink: Ink): PageLook {
	const none: PageLook = { turn: 0, angle: 0, staves: false };
	const { width, height, xs, ys } = ink;
	if (xs.length < 500 || xs.length > width * height * MOST_INK) return none;
	const flat = level(xs, ys, width, height);
	const upright = level(ys, xs, height, width);
	// Barlines run the other way too, but far fewer and shorter than the staves.
	const onSide = upright.lines >= LINES && upright.score > flat.score * 1.3;
	if (!onSide && flat.lines < LINES) return none;
	const round = (angle: number) => Math.round(angle * 20) / 20 || 0;
	// Lines that fall to the right come level by turning back.
	if (!onSide) return { turn: 0, angle: round(-flat.angle), staves: true };
	// Turned clockwise, what is at the bottom comes to the left, where staves begin.
	return { turn: beginsAtEnd(ys) ? 90 : 270, angle: round(upright.angle), staves: true };
}

/** A point of the page after its turn and its angle, both clockwise; the angle about the middle. */
export function placer(width: number, height: number, turn: Turn, angle: number): (x: number, y: number) => [number, number] {
	const [w, h] = turn % 180 ? [height, width] : [width, height];
	const [cos, sin] = [Math.cos(angle * RAD), Math.sin(angle * RAD)];
	return (x, y) => {
		const [u, v] = turn === 90 ? [height - y, x] : turn === 180 ? [width - x, height - y] : turn === 270 ? [y, width - x] : [x, y];
		const [dx, dy] = [u - w / 2, v - h / 2];
		return [w / 2 + dx * cos - dy * sin, h / 2 + dx * sin + dy * cos];
	};
}

/**
 * Only the ink inside a frame on the page turned like this. What lies around the paper, such as a
 * table, a shadow or half of the next page, can hide the staves from `lookAt`.
 */
export function inkWithin(ink: Ink, turn: Turn, angle: number, { left, top, right, bottom }: Box): Ink {
	const [width, height] = turn % 180 ? [ink.height, ink.width] : [ink.width, ink.height];
	const place = placer(ink.width, ink.height, turn, angle);
	const inside = Array.from(ink.xs.keys()).filter((i) => {
		const [x, y] = place(ink.xs[i], ink.ys[i]);
		return x >= left * width && x <= right * width && y >= top * height && y <= bottom * height;
	});
	return { ...ink, xs: Uint16Array.from(inside, (i) => ink.xs[i]), ys: Uint16Array.from(inside, (i) => ink.ys[i]) };
}

/** Pixels to a cell, when looking for where the music is; dust fills one or two cells. */
const CELL = 6;

/** Where the music is on the page once it is turned like this; null on an empty page. Dust doesn't count. */
export function contentBox(ink: Ink, turn: Turn, angle: number): Box | null {
	const [width, height] = turn % 180 ? [ink.height, ink.width] : [ink.width, ink.height];
	const place = placer(ink.width, ink.height, turn, angle);
	const columns = Math.ceil(width / CELL);
	const rows = Math.ceil(height / CELL);
	const cells = new Uint16Array(columns * rows);
	for (let i = 0; i < ink.xs.length; i++) {
		const [x, y] = place(ink.xs[i], ink.ys[i]);
		const [column, row] = [Math.floor(x / CELL), Math.floor(y / CELL)];
		if (column >= 0 && row >= 0 && column < columns && row < rows) cells[row * columns + column]++;
	}
	const inked = (column: number, row: number) => column >= 0 && row >= 0 && column < columns && row < rows && cells[row * columns + column] >= 2;
	const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
	for (let row = 0; row < rows; row++)
		for (let column = 0; column < columns; column++) {
			if (!inked(column, row)) continue;
			let near = 0;
			for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (inked(column + dx, row + dy)) near++;
			if (near < 5) continue;
			box.left = Math.min(box.left, column);
			box.right = Math.max(box.right, column + 1);
			box.top = Math.min(box.top, row);
			box.bottom = Math.max(box.bottom, row + 1);
		}
	if (box.right < box.left) return null;
	return { left: (box.left * CELL) / width, right: Math.min(1, (box.right * CELL) / width), top: (box.top * CELL) / height, bottom: Math.min(1, (box.bottom * CELL) / height) };
}
