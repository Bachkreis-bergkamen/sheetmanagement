import type { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import { pdfPoint } from '#lib/practice/marks-pdf.ts';
import { MIN_ANGLE, type Box, type PageLook, type Turn } from './scan-look.ts';

/**
 * Straightening a scan (#455): what to do with each page, as one movement for the preview and for
 * the PDF. The scanned picture itself is only placed differently in the new PDF, not drawn again,
 * so it stays as sharp as it was; unless the page is cleaned too (scan-clean.ts), then the clean
 * picture takes its place.
 */

/** A cleaned page as shown, before any turning: one bit per pixel, 1 is white, packed as a PDF's Flate stream. */
export interface CleanImage {
	width: number;
	height: number;
	data: Uint8Array;
}

/** What a librarian chose for a page, or the app suggests. */
export interface PageFix {
	turn: Turn;
	/** Degrees clockwise after the turn. */
	angle: number;
	/** Where the music is on the page turned like this; only needed for even margins. */
	box?: Box | null;
	/** The frame drawn by hand on the page turned like this: what lies outside is cut away. */
	crop?: Box | null;
	/** Put in place of the scan. */
	clean?: CleanImage | null;
}

/** x' = a·x + c·y + e, y' = b·x + d·y + f; as in SVG, canvas and PDF. */
export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

/** A page as it is shown, in points, and how its points move; y runs down. */
export interface PagePlan {
	width: number;
	height: number;
	matrix: Matrix;
	/** Whether the page changes at all; one that doesn't is copied as it is. */
	changed: boolean;
	/** On a page larger than the frame drawn by hand: only this part shows the scan. In points, y down. */
	clip?: { x: number; y: number; width: number; height: number } | null;
	clean?: CleanImage | null;
}

export interface Size {
	width: number;
	height: number;
}

/** First `one`, then `two`. (Not called "then": a module with such an export never finishes loading in `await import()`.) */
export const combine = (one: Matrix, two: Matrix): Matrix => [
	one[0] * two[0] + one[1] * two[2],
	one[0] * two[1] + one[1] * two[3],
	one[2] * two[0] + one[3] * two[2],
	one[2] * two[1] + one[3] * two[3],
	one[4] * two[0] + one[5] * two[2] + two[4],
	one[4] * two[1] + one[5] * two[3] + two[5]
];

const turned = ({ width, height }: Size, turn: Turn): Size => (turn % 180 ? { width: height, height: width } : { width, height });

/** A frame on a page that is turned once more. */
export const turnBox = ({ left, top, right, bottom }: Box, by: 90 | 270): Box =>
	by === 90 ? { left: 1 - bottom, top: left, right: 1 - top, bottom: right } : { left: top, top: 1 - right, right: bottom, bottom: 1 - left };

const TURNS: Record<Turn, (size: Size) => Matrix> = {
	0: () => [1, 0, 0, 1, 0, 0],
	90: ({ height }) => [0, 1, -1, 0, height, 0],
	180: ({ width, height }) => [-1, 0, 0, -1, width, height],
	270: ({ width }) => [0, -1, 1, 0, 0, width]
};

/** The free edge around the music, of the page's shorter side: about 8 mm on A4, what printers need and a little more. */
const MARGIN = 0.038;
/** Larger than this the notes of a small part would look out of place. */
const MOST_SCALE = 1.35;
const LEAST_SCALE = 0.8;

/** How much all pages of a part can grow or shrink so the music fills them; one size for all, as printed. */
export function commonScale(sizes: Size[], fixes: PageFix[]): number {
	const room = fixes.flatMap(({ turn, box }, i) => {
		if (!box) return [];
		const { width, height } = turned(sizes[i], turn);
		const margin = MARGIN * Math.min(width, height);
		return [(width - 2 * margin) / ((box.right - box.left) * width), (height - 2 * margin) / ((box.bottom - box.top) * height)];
	});
	return room.length ? Math.min(MOST_SCALE, Math.max(LEAST_SCALE, Math.min(...room))) : 1;
}

/**
 * The pages as they will be. With `even`, the music is made as large as fits on all of them and put in
 * the middle. A page cut by hand becomes as small as its frame; with `even` it keeps its size, as the
 * others do, and only the frame shows on it.
 */
export function planPages(sizes: Size[], fixes: PageFix[], even: boolean): PagePlan[] {
	const scale = even ? commonScale(sizes, fixes) : 1;
	return fixes.map((fix, i) => {
		const { width, height } = turned(sizes[i], fix.turn);
		const [cos, sin] = [Math.cos((fix.angle * Math.PI) / 180), Math.sin((fix.angle * Math.PI) / 180)];
		const [x, y] = [width / 2, height / 2];
		let matrix = combine(TURNS[fix.turn](sizes[i]), [cos, sin, -sin, cos, x - x * cos + y * sin, y - x * sin - y * cos]);
		let moved = false;
		const { crop } = fix;
		const frame = crop && { x: crop.left * width, y: crop.top * height, width: (crop.right - crop.left) * width, height: (crop.bottom - crop.top) * height };
		if (frame && !even) return { width: frame.width, height: frame.height, matrix: combine(matrix, [1, 0, 0, 1, -frame.x, -frame.y]), changed: true, clean: fix.clean };
		let clip = frame;
		if (even && fix.box) {
			const margin = MARGIN * Math.min(width, height);
			const { left, right, top, bottom } = fix.box;
			const tall = (bottom - top) * height * scale;
			// Across in the middle; down where it was, unless it would run over an edge: a last page with two staves stays at the top.
			const toTop = Math.max(margin, Math.min(top * height, height - margin - tall));
			const across = width / 2 - ((left + right) / 2) * width * scale;
			const down = toTop - top * height * scale;
			moved = Math.abs(scale - 1) > 0.005 || Math.abs(across) > 1 || Math.abs(down) > 1;
			if (moved) {
				matrix = combine(matrix, [scale, 0, 0, scale, across, down]);
				clip = frame && { x: frame.x * scale + across, y: frame.y * scale + down, width: frame.width * scale, height: frame.height * scale };
			}
		}
		return { width, height, matrix, changed: moved || fix.turn !== 0 || fix.angle !== 0 || !!frame || !!fix.clean, clip, clean: fix.clean };
	});
}

/** What the app suggests for a page: its turn, and its angle when it is crooked enough to see. */
export const suggestFix = (look: PageLook): Pick<PageFix, 'turn' | 'angle'> => ({ turn: look.turn, angle: Math.abs(look.angle) >= MIN_ANGLE ? look.angle : 0 });

/**
 * Whether even margins are worth suggesting: the music could be clearly larger, runs into the
 * edge, or sits clearly off the middle on some page.
 */
export function wantsEvenMargins(sizes: Size[], fixes: PageFix[]): boolean {
	const boxes = fixes.flatMap(({ box }) => (box ? [box] : []));
	if (!boxes.length) return false;
	return commonScale(sizes, fixes) > 1.08 || boxes.some(({ left, right, bottom, top }) => Math.min(left, 1 - right, top, 1 - bottom) < 0.01 || Math.abs((left + right) / 2 - 0.5) > 0.05);
}

/** The pages (from 1) of a scan that lie wrong: on their side or visibly crooked. */
export const wrongPages = (looks: PageLook[]): number[] => looks.flatMap((look, i) => (suggestFix(look).turn || suggestFix(look).angle ? [i + 1] : []));

/** The movement in the page's own PDF coordinates (y up, from its crop box, before its rotation) to the new page's. */
export function pdfMatrix({ matrix, height }: PagePlan, box: Size & { x: number; y: number }, rotation: number): Matrix {
	const [w, h] = rotation % 180 ? [box.height, box.width] : [box.width, box.height];
	// Three corners of the page as shown, with where they are in the PDF: the way from there to here.
	const [ox, oy] = pdfPoint(0, 0, box, rotation);
	const [rx, ry] = pdfPoint(1, 0, box, rotation);
	const [dx, dy] = pdfPoint(0, 1, box, rotation);
	const right = [(rx - ox) / w, (ry - oy) / w];
	const down = [(dx - ox) / h, (dy - oy) / h];
	const toShown: Matrix = [right[0], down[0], right[1], down[1], -(ox * right[0] + oy * right[1]), -(ox * down[0] + oy * down[1])];
	return combine(combine(toShown, matrix), [1, 0, 0, -1, 0, height]);
}

/** Draws a cleaned page where the scan would lie. What else was on the page, such as recognised text, is not kept. */
async function drawClean(page: PDFPage, { width, height, data }: CleanImage, { matrix, height: to }: PagePlan, shown: Size) {
	const { concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState } = await import('@cantoo/pdf-lib');
	const { context } = page.doc;
	const image = context.stream(data, { Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: 'DeviceGray', BitsPerComponent: 1, Filter: 'FlateDecode' });
	const name = page.node.newXObject('Scan', context.register(image));
	// A PDF's pictures are one by one with y up.
	const place = combine(combine([shown.width, 0, 0, -shown.height, 0, shown.height], matrix), [1, 0, 0, -1, 0, to]);
	page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...place), drawObject(name), popGraphicsState());
}

/** The new PDF. Pages that stay as they are are copied; the others are placed on new pages, cut at the edges of the old one. */
export async function fixPdf(source: PDFDocument, plans: PagePlan[]): Promise<Uint8Array> {
	const { PDFDocument: Pdf, clip, endPath, popGraphicsState, pushGraphicsState, rectangle } = await import('@cantoo/pdf-lib');
	const doc = await Pdf.create();
	const pages = source.getPages();
	const moving = plans.flatMap((plan, i) => (plan.changed && !plan.clean ? [i] : []));
	const staying = plans.flatMap((plan, i) => (plan.changed ? [] : [i]));
	const boxes = pages.map((page) => page.getCropBox());
	const rotation = (i: number) => ((pages[i].getRotation().angle % 360) + 360) % 360;
	const placed = await doc.embedPages(
		moving.map((i) => pages[i]),
		moving.map((i) => ({ left: boxes[i].x, bottom: boxes[i].y, right: boxes[i].x + boxes[i].width, top: boxes[i].y + boxes[i].height })),
		moving.map((i) => pdfMatrix(plans[i], boxes[i], rotation(i)))
	);
	const copied = await doc.copyPages(source, staying);
	for (const [i, plan] of plans.entries()) {
		if (!plan.changed) {
			doc.addPage(copied[staying.indexOf(i)]);
			continue;
		}
		const page = doc.addPage([plan.width, plan.height]);
		const { width, height } = boxes[i];
		if (plan.clip) page.pushOperators(pushGraphicsState(), rectangle(plan.clip.x, plan.height - plan.clip.y - plan.clip.height, plan.clip.width, plan.clip.height), clip(), endPath());
		if (plan.clean) await drawClean(page, plan.clean, plan, rotation(i) % 180 ? { width: height, height: width } : { width, height });
		else page.drawPage(placed[moving.indexOf(i)], { x: 0, y: 0, xScale: 1, yScale: 1 });
		if (plan.clip) page.pushOperators(popGraphicsState());
	}
	return doc.save();
}
