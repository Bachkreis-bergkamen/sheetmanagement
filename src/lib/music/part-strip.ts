import type { Cut, Loose, StaffCut } from './part-cut.ts';

/**
 * A staff cut from the score, as a picture of its own: what belongs to it in the greys of the
 * scan, all else white, and the free-standing words as pieces laid over it, to be taken or left.
 */

/** White where nothing is; as many bytes as pixels. */
export interface Picture {
	x: number;
	y: number;
	width: number;
	height: number;
	greys: Uint8Array;
}
export interface Word extends Picture {
	kept: boolean;
	above: boolean;
}
export interface Strip {
	width: number;
	height: number;
	staff: Picture;
	words: Word[];
	gap: number;
	/** Where clef and key end, in gaps from the staff's left. */
	key: number;
	/** Free room left of the staff, in pixels. */
	pad: number;
	bars: number[];
}

/** The scan's own greys where the piece is, with the soft edges around its ink. */
function picture(greys: Uint8Array, pageWidth: number, cut: Cut): Omit<Picture, 'x' | 'y'> {
	const { width, height, mask } = cut;
	const out = new Uint8Array(width * height).fill(255);
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			const i = y * width + x;
			const near = mask[i] || (x && mask[i - 1]) || (x < width - 1 && mask[i + 1]) || (y && mask[i - width]) || (y < height - 1 && mask[i + width]);
			// Ink is made black and paper white, as a scan's are neither.
			if (near) out[i] = mask[i] ? Math.min(60, greys[(cut.y + y) * pageWidth + cut.x + x] >> 1) : Math.max(120, greys[(cut.y + y) * pageWidth + cut.x + x]);
		}
	return { width, height, greys: out };
}

export function stripOf(greys: Uint8Array, pageWidth: number, cut: StaffCut): Strip {
	const beside = cut.loose.filter((word) => !word.above);
	const above = cut.loose.filter((word) => word.above);
	const top = Math.min(cut.y, ...beside.map((word) => word.y));
	const bottom = Math.max(cut.y + cut.height, ...beside.map((word) => word.y + word.height));
	// What stands above the whole system comes closer: right above this staff.
	const highest = Math.min(...above.map((word) => word.y));
	const band = above.length ? Math.max(...above.map((word) => word.y + word.height)) - highest + Math.round(cut.gap * 0.6) : 0;
	const place = (word: Loose) => (word.above ? word.y - highest : word.y - top + band);
	// A bar number may begin left of the staff.
	const pad = Math.max(0, ...cut.loose.map((word) => cut.x - word.x));
	return {
		width: cut.width + pad,
		height: bottom - top + band,
		staff: { x: pad, y: cut.y - top + band, ...picture(greys, pageWidth, cut) },
		words: cut.loose.map((word) => ({ x: word.x - cut.x + pad, y: place(word), kept: word.kept, above: word.above, ...picture(greys, pageWidth, word) })),
		gap: cut.gap,
		key: cut.key,
		pad,
		bars: cut.bars.map((x) => x + pad)
	};
}

/** The rows a stretch of the strip really uses: the staff's own ink and the words that are kept. */
export function rowsUsed(strip: Strip, from: number, to: number): [number, number] {
	let [top, bottom] = [Infinity, -Infinity];
	for (const piece of [strip.staff, ...strip.words.filter((word) => word.kept)]) {
		const [left, right] = [Math.max(0, Math.floor(from - piece.x)), Math.min(piece.width, Math.ceil(to - piece.x))];
		if (left >= right) continue;
		const inked = (row: number) => {
			for (let x = left; x < right; x++) if (piece.greys[row * piece.width + x] < 200) return true;
			return false;
		};
		let first = 0;
		while (first < piece.height && !inked(first)) first++;
		if (first === piece.height) continue;
		let last = piece.height - 1;
		while (!inked(last)) last--;
		top = Math.min(top, piece.y + first);
		bottom = Math.max(bottom, piece.y + last + 1);
	}
	return bottom < 0 ? [0, strip.height] : [top, bottom];
}

/** The strip with a box of it wiped white: a stray sign, a pencil mark. Everything in it goes, words too. */
export function erased(strip: Strip, box: { x: number; y: number; width: number; height: number }): Strip {
	const wiped = <T extends Picture>(piece: T): T => {
		const [left, right] = [Math.max(0, Math.floor(box.x - piece.x)), Math.min(piece.width, Math.ceil(box.x + box.width - piece.x))];
		const [top, bottom] = [Math.max(0, Math.floor(box.y - piece.y)), Math.min(piece.height, Math.ceil(box.y + box.height - piece.y))];
		if (left >= right || top >= bottom) return piece;
		const greys = piece.greys.slice();
		for (let y = top; y < bottom; y++) greys.fill(255, y * piece.width + left, y * piece.width + right);
		return { ...piece, greys };
	};
	return { ...strip, staff: wiped(strip.staff), words: strip.words.map(wiped) };
}
