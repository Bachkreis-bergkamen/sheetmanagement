import { headsOf, inked, itemsOf, type Inked, type Rests } from './part-bars.ts';
import { layout, PAGE, STAFF, type LineOut } from './part-layout.ts';
import { cutStaff, scaled, steadied } from './part-cut.ts';
import { stripOf, type Picture, type Strip } from './part-strip.ts';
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
export async function cutPage(score: OpenScore, page: FoundPage, staves: (number | null)[]): Promise<(Strip | Rests)[]> {
	const { canvas } = await levelPage(score, page.number, CUT_WIDTH, page.look);
	const { width, height } = canvas;
	const rgba = pixels(canvas);
	empty(canvas);
	const bits = { bits: bitsOf(inkOf(rgba, width, height)), width, height };
	const greys = new Uint8Array(width * height);
	for (let i = 0; i < greys.length; i++) greys[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
	const systems = page.systems.map((system) => system.map((staff) => steadied(bits, scaled(staff, width / page.width))));
	return systems.map((system, i) => {
		const staff = staves[i];
		// Any staff tells the system's bars.
		const cut = cutStaff(bits, system, staff ?? 0, systems[i - 1]?.at(-1), systems[i + 1]?.[0]);
		return staff === null ? { rest: Math.max(1, cut.bars.length) } : stripOf(greys, width, cut);
	});
}

/** Draws greys as ink on nothing, so words can lie over the staff. */
export function drawPicture(context: CanvasRenderingContext2D, { x, y, width, height, greys }: Picture) {
	const image = new ImageData(width, height);
	for (let i = 0; i < greys.length; i++) image.data[i * 4 + 3] = 255 - greys[i];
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
	page: (n: number, all: number) => string;
}

/** Pixels to a millimetre: 300 dots per inch. */
const DOTS = 300 / 25.4;

/** Five clean lines instead of the scan's, which are broken and of another strength in every line. */
function drawStaff(context: CanvasRenderingContext2D, { y, width, scale }: LineOut) {
	const space = (STAFF * scale * DOTS) / 4;
	const thick = Math.max(2, Math.round(space * 0.11));
	for (let line = 0; line < 5; line++) context.fillRect(Math.round(PAGE.margin * DOTS), Math.round(y * DOTS + line * space - thick / 2), Math.round(width * DOTS), thick);
}

/** Bars of rest as printed parts show them: a thick bar with their number over it. */
function drawRests(context: CanvasRenderingContext2D, { y, scale, rests }: LineOut) {
	const space = (STAFF * scale * DOTS) / 4;
	const top = y * DOTS;
	for (const { rest, x, width } of rests) {
		const [left, right] = [x * DOTS, (x + width) * DOTS];
		const middle = (left + right) / 2;
		context.fillRect(Math.round(right - space * 0.16), Math.round(top), Math.round(space * 0.16), Math.round(space * 4));
		if (rest === 1) context.fillRect(middle - space * 0.6, top + space, space * 1.2, space * 0.55);
		else {
			const [from, to] = [left + space * 1.2, right - space * 1.4];
			context.fillRect(from, top + space * 1.6, to - from, space * 0.8);
			for (const end of [from, to]) context.fillRect(end - space * 0.08, top + space, space * 0.16, space * 2);
			context.font = `bold ${space * 2.3}px serif`;
			context.textAlign = 'center';
			context.fillText(String(rest), middle, top - space * 0.7);
		}
	}
}

/** The finished part as a PDF in A4. */
export async function printPart(lines: (Strip | Rests)[], texts: PaperTexts): Promise<{ pdf: Blob; pages: number }> {
	const heads = headsOf(lines.filter((line): line is Strip => !('rest' in line)));
	const ready = lines.map((line) => ('rest' in line ? line : inked(line, heads.shift())));
	const pages = layout(ready, itemsOf(ready));
	const { PDFDocument } = await import('@cantoo/pdf-lib');
	const doc = await PDFDocument.create();
	doc.setTitle(`${texts.title} – ${texts.part}`);
	const paper = document.createElement('canvas');
	const strips = new Map<number, HTMLCanvasElement>();
	for (const [n, placed] of pages.entries()) {
		paper.width = Math.round(PAGE.width * DOTS);
		paper.height = Math.round(PAGE.height * DOTS);
		const context = paper.getContext('2d')!;
		context.fillStyle = 'white';
		context.fillRect(0, 0, paper.width, paper.height);
		context.fillStyle = 'black';
		context.imageSmoothingQuality = 'high';
		const write = (text: string, x: number, y: number, size: number, align: CanvasTextAlign, weight = 'normal', room = PAGE.width - 2 * PAGE.margin) => {
			context.font = `${weight} ${size * DOTS}px serif`;
			context.textAlign = align;
			context.fillText(text, x * DOTS, y * DOTS, room * DOTS);
			return Math.min(room, context.measureText(text).width / DOTS);
		};
		if (!n) {
			write(texts.title, PAGE.width / 2, PAGE.top + 6, 7.5, 'center', 'bold');
			const free = PAGE.width - 2 * PAGE.margin - 8 - write(texts.part, PAGE.margin, PAGE.top + 15, 5, 'left', 'bold');
			// Many composers take two lines rather than run into the part's name.
			context.font = `${4 * DOTS}px serif`;
			const names = [''];
			for (const word of texts.composer.split(' ')) {
				const longer = `${names.at(-1)} ${word}`.trim();
				if (names.length > 1 || context.measureText(longer).width <= free * DOTS) names[names.length - 1] = longer;
				else names.push(word);
			}
			names.forEach((name, i) => write(name, PAGE.width - PAGE.margin, PAGE.top + 15 - (names.length - 1 - i) * 4.6, 4, 'right', 'normal', free));
		}
		write(`${texts.title} · ${texts.part} · ${texts.source} · ${texts.page(n + 1, pages.length)}`, PAGE.width / 2, PAGE.height - 6, 2.6, 'center');
		for (const row of placed) {
			drawStaff(context, row);
			drawRests(context, row);
			for (const { line, from, to, x, width } of row.pieces) {
				const strip = ready[line] as Inked;
				if (!strips.has(line)) strips.set(line, inkedCanvas(strip));
				const middle = (from + to) >> 1;
				const size = (STAFF * row.scale * DOTS) / (strip.bottom[middle] - strip.top[middle]);
				// Whole pixels across, so no seam shows between two pieces.
				const [left, right] = [Math.round(x * DOTS), Math.round((x + width) * DOTS)];
				context.drawImage(strips.get(line)!, from, 0, to - from, strip.height, left, row.y * DOTS - strip.top[middle] * size, Math.max(1, right - left), strip.height * size);
			}
		}
		// A line may go on over the page's end; what is done with is let go, as phones hold few pictures.
		const lowest = Math.min(...(pages[n + 1] ?? []).flatMap((row) => row.pieces.map((piece) => piece.line)));
		for (const [line, canvas] of strips)
			if (line < lowest) {
				empty(canvas);
				strips.delete(line);
			}
		const jpeg = await new Promise<Blob | null>((done) => paper.toBlob(done, 'image/jpeg', 0.8));
		if (!jpeg) throw new Error('The browser gave no picture.');
		const [width, height] = [(PAGE.width * 72) / 25.4, (PAGE.height * 72) / 25.4];
		doc.addPage([width, height]).drawImage(await doc.embedJpg(await jpeg.arrayBuffer()), { x: 0, y: 0, width, height });
	}
	empty(paper);
	return { pdf: new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' }), pages: pages.length };
}

function inkedCanvas({ width, height, greys }: Inked): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [width, height];
	drawPicture(canvas.getContext('2d')!, { x: 0, y: 0, width, height, greys });
	return canvas;
}
