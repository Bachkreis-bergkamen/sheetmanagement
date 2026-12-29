import { layout, PAGE, type LineIn, type Placed, type RestIn } from './part-layout.ts';
import { cutStaff, scaled } from './part-cut.ts';
import { rowsUsed, stripOf, type Picture, type Strip } from './part-strip.ts';
import { inkOf, lookAt, type PageLook } from './scan-look.ts';
import { pageSize, renderPage, type OpenScore } from './score-reader.ts';
import { smallPicture } from './split-sheet.ts';
import { bitsOf, staffSystems, type StaffShape } from './staff-lines.ts';

/**
 * Makes a part out of a score in the browser: finds the staves of its pages, cuts the wanted ones
 * out and prints them onto pages of their own. The PDF comes from the archive and nothing leaves
 * the browser before the part is sent.
 */

/** Wide enough that the lines of a score's small staves are still apart. */
const FIND_WIDTH = 1600;
/** Drawn this wide to cut: what the scans hold, and still under the 16 million pixels an iPhone draws. */
const CUT_WIDTH = 3000;
const MOST_PIXELS = 15_000_000;
/** The page to tap on. */
const SHOWN_WIDTH = 1000;
/** Less crooked than this the staves are followed as they lie. */
const LEVEL = 0.15;

export interface FoundPage {
	number: number;
	look: PageLook;
	/** The size the staves were measured at. */
	width: number;
	height: number;
	systems: StaffShape[][];
	picture: Blob;
}

const empty = (canvas: HTMLCanvasElement) => (canvas.width = canvas.height = 0);

/** The page drawn about this wide, upright and level. */
async function levelPage(score: OpenScore, number: number, wide: number, look?: PageLook): Promise<{ canvas: HTMLCanvasElement; look: PageLook }> {
	const { width, height } = await pageSize(score, number);
	const ratio = window.devicePixelRatio || 1;
	const drawn = document.createElement('canvas');
	const draw = (turned: boolean) => {
		const across = turned ? (wide * width) / height : wide;
		return renderPage(score, number, drawn, across / ratio, MOST_PIXELS / ratio ** 2);
	};
	await draw(!!look && look.turn % 180 !== 0);
	if (!look) {
		look = lookAt(inkOf(pixels(drawn), drawn.width, drawn.height));
		if (look.turn % 180) await draw(true);
	}
	if (!look.turn && Math.abs(look.angle) < LEVEL) return { canvas: drawn, look };
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = look.turn % 180 ? [drawn.height, drawn.width] : [drawn.width, drawn.height];
	const context = canvas.getContext('2d', { willReadFrequently: true })!;
	context.fillStyle = 'white';
	context.fillRect(0, 0, canvas.width, canvas.height);
	context.imageSmoothingQuality = 'high';
	context.translate(canvas.width / 2, canvas.height / 2);
	context.rotate(((look.turn + look.angle) * Math.PI) / 180);
	context.drawImage(drawn, -drawn.width / 2, -drawn.height / 2);
	empty(drawn);
	return { canvas, look };
}

const pixels = (canvas: HTMLCanvasElement) => canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data;

/** Finds the staves of a page (from 1). */
export async function findStaves(score: OpenScore, number: number): Promise<FoundPage> {
	const { canvas, look } = await levelPage(score, number, FIND_WIDTH);
	const { width, height } = canvas;
	const systems = staffSystems(inkOf(pixels(canvas), width, height));
	const small = document.createElement('canvas');
	small.width = SHOWN_WIDTH;
	small.height = Math.round((SHOWN_WIDTH * height) / width);
	const context = small.getContext('2d')!;
	context.imageSmoothingQuality = 'high';
	context.drawImage(canvas, 0, 0, small.width, small.height);
	empty(canvas);
	return { number, look, width, height, systems, picture: await smallPicture(small) };
}

/** The wanted staff of each of a page's systems, cut out; null where the instrument has none, with the bars it rests. */
export async function cutPage(score: OpenScore, page: FoundPage, staves: (number | null)[]): Promise<(Strip | RestIn)[]> {
	const { canvas } = await levelPage(score, page.number, CUT_WIDTH, page.look);
	const { width, height } = canvas;
	const rgba = pixels(canvas);
	empty(canvas);
	const bits = { bits: bitsOf(inkOf(rgba, width, height)), width, height };
	const greys = new Uint8Array(width * height);
	for (let i = 0; i < greys.length; i++) greys[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
	const systems = page.systems.map((system) => system.map((staff) => scaled(staff, width / page.width)));
	return systems.map((system, i) => {
		const staff = staves[i];
		// Any staff tells the system's bars.
		const cut = cutStaff(bits, system, staff ?? 0, systems[i - 1]?.at(-1), systems[i + 1]?.[0]);
		return staff === null ? { rest: Math.max(1, cut.bars.length) } : stripOf(greys, width, cut);
	});
}

/** Draws greys as ink on nothing, so words can lie over the staff. */
export function drawPicture(context: CanvasRenderingContext2D, { x, y, width, height, greys }: Picture, light = 0) {
	const image = new ImageData(width, height);
	for (let i = 0; i < greys.length; i++) {
		image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = light;
		image.data[i * 4 + 3] = 255 - greys[i];
	}
	const piece = document.createElement('canvas');
	[piece.width, piece.height] = [width, height];
	piece.getContext('2d')!.putImageData(image, 0, 0);
	context.drawImage(piece, x, y);
	empty(piece);
}

export interface PaperTexts {
	part: string;
	title: string;
	composer: string;
	/** "Aus der Partitur geschnitten", at the foot. */
	source: string;
	rest: (bars: number) => string;
	page: (n: number, all: number) => string;
}

/** Pixels to a millimetre: 300 dots per inch. */
const DOTS = 300 / 25.4;
/** What only stood above the score's top staff is printed a little lighter than the part's own signs. */
const ABOVE = 70;

function drawLine(context: CanvasRenderingContext2D, strip: HTMLCanvasElement, piece: Exclude<Placed, RestIn>) {
	const { key, from, to, top, bottom, scale } = piece;
	const by = scale * DOTS;
	const [x, y] = [piece.x * DOTS, piece.y * DOTS];
	const height = bottom - top;
	if (key) context.drawImage(strip, 0, top, key, height, x, y, key * by, height * by);
	context.drawImage(strip, from, top, to - from, height, x + key * by, y, (to - from) * by, height * by);
}

function drawRest(context: CanvasRenderingContext2D, { x, y, width, height, rest }: Extract<Placed, RestIn>, texts: PaperTexts) {
	const mid = (y + height * 0.7) * DOTS;
	const [from, to] = [(x + 12) * DOTS, (x + width - 12) * DOTS];
	context.fillRect(from, mid - 0.7 * DOTS, to - from, 1.4 * DOTS);
	for (const end of [from, to]) context.fillRect(end - 0.2 * DOTS, mid - 2.5 * DOTS, 0.4 * DOTS, 5 * DOTS);
	context.font = `bold ${5 * DOTS}px serif`;
	context.textAlign = 'center';
	context.fillText(texts.rest(rest), (from + to) / 2, mid - 2.6 * DOTS);
}

/** The finished part as a PDF in A4. */
export async function printPart(lines: (Strip | RestIn)[], texts: PaperTexts, options: { larger: boolean }): Promise<{ pdf: Blob; pages: number }> {
	const keyed = lines.map((line): LineIn | RestIn => ('rest' in line ? line : { ...line, key: line.key + line.pad / line.gap, rows: (from, to) => rowsUsed(line, from, to) }));
	const pages = layout(keyed, options);
	const { PDFDocument } = await import('@cantoo/pdf-lib');
	const doc = await PDFDocument.create();
	doc.setTitle(`${texts.title} – ${texts.part}`);
	const paper = document.createElement('canvas');
	for (const [n, placed] of pages.entries()) {
		paper.width = Math.round(PAGE.width * DOTS);
		paper.height = Math.round(PAGE.height * DOTS);
		const context = paper.getContext('2d')!;
		context.fillStyle = 'white';
		context.fillRect(0, 0, paper.width, paper.height);
		context.fillStyle = 'black';
		context.imageSmoothingQuality = 'high';
		const write = (text: string, x: number, y: number, size: number, align: CanvasTextAlign, weight = 'normal') => {
			context.font = `${weight} ${size * DOTS}px serif`;
			context.textAlign = align;
			context.fillText(text, x * DOTS, y * DOTS, (PAGE.width - 2 * PAGE.margin) * DOTS);
		};
		if (!n) {
			write(texts.title, PAGE.width / 2, PAGE.margin + 9, 8, 'center', 'bold');
			write(texts.part, PAGE.margin, PAGE.margin + 21, 5.5, 'left', 'bold');
			write(texts.composer, PAGE.width - PAGE.margin, PAGE.margin + 21, 4, 'right');
		}
		write(`${texts.title} · ${texts.part} · ${texts.source} · ${texts.page(n + 1, pages.length)}`, PAGE.width / 2, PAGE.height - 6, 2.8, 'center');
		let drawn = { line: -1, canvas: document.createElement('canvas') };
		for (const each of placed) {
			if ('rest' in each) {
				drawRest(context, each, texts);
				continue;
			}
			if (drawn.line !== each.line) {
				empty(drawn.canvas);
				drawn = { line: each.line, canvas: stripCanvas(lines[each.line] as Strip) };
			}
			drawLine(context, drawn.canvas, each);
		}
		empty(drawn.canvas);
		const jpeg = await new Promise<Blob | null>((done) => paper.toBlob(done, 'image/jpeg', 0.8));
		if (!jpeg) throw new Error('The browser gave no picture.');
		const [width, height] = [(PAGE.width * 72) / 25.4, (PAGE.height * 72) / 25.4];
		doc.addPage([width, height]).drawImage(await doc.embedJpg(await jpeg.arrayBuffer()), { x: 0, y: 0, width, height });
	}
	empty(paper);
	return { pdf: new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' }), pages: pages.length };
}

/** A line as it will be printed: the staff and the words that are kept. */
export function stripCanvas(strip: Strip): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [strip.width, strip.height];
	const context = canvas.getContext('2d')!;
	drawPicture(context, strip.staff);
	for (const word of strip.words) if (word.kept) drawPicture(context, word, word.above ? ABOVE : 0);
	return canvas;
}
