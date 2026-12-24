import { openScore, pageSize, renderPage, type OpenScore } from './score-reader.ts';
import { fixPdf, suggestFix, wrongPages, type PageFix, type PagePlan, type Size } from './scan-fix.ts';
import { contentBox, inkOf, lookAt, type Ink, type PageLook } from './scan-look.ts';

/** Drawn this wide a staff line is still one or two pixels thick, and a page is measured in a blink. */
const LOOK_WIDTH = 900;
/** What the preview keeps of a page: small enough for a score of a hundred. */
const PREVIEW_WIDTH = 480;
/** And where a whole piece is shown at once. */
const THUMB_WIDTH = 320;

export interface ScannedPage {
	/** As shown, in points. */
	size: Size;
	ink: Ink;
	look: PageLook;
	picture: HTMLCanvasElement;
}

/** Draws one page (from 1) and finds out how it lies. */
export async function scanPage(score: OpenScore, number: number, pictureWidth = PREVIEW_WIDTH): Promise<ScannedPage> {
	const size = await pageSize(score, number);
	const canvas = document.createElement('canvas');
	await renderPage(score, number, canvas, LOOK_WIDTH / (window.devicePixelRatio || 1));
	const { width, height } = canvas;
	const ink = inkOf(canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height).data, width, height);
	const picture = document.createElement('canvas');
	picture.width = pictureWidth;
	picture.height = Math.round((pictureWidth * height) / width);
	const small = picture.getContext('2d')!;
	// Without it thin staff lines that run crooked break into waves.
	small.imageSmoothingQuality = 'high';
	small.drawImage(canvas, 0, 0, picture.width, picture.height);
	// iOS counts every canvas against a small budget until it is empty.
	canvas.width = canvas.height = 0;
	return { size, ink, look: lookAt(ink), picture };
}

/** A file looked through: what the app suggests for its pages, and them small, to show the result. */
export interface ScannedFile {
	sizes: Size[];
	fixes: PageFix[];
	pictures: HTMLCanvasElement[];
	/** The pages (from 1) that lie wrong. */
	wrong: number[];
}

/**
 * Looks at every page of a file. Of one that lies right nothing but that is kept, and of the others
 * only small pictures: a whole piece can have hundreds of pages. Null when `stopped` says so.
 */
export async function scanFile(fileId: string, stopped: () => boolean = () => false): Promise<ScannedFile | null> {
	const score = await openScore(fileId);
	try {
		const looks: PageLook[] = [];
		const found: ScannedFile = { sizes: [], fixes: [], pictures: [], wrong: [] };
		for (let number = 1; number <= score.doc.numPages; number++) {
			if (stopped()) return null;
			const { size, ink, look, picture } = await scanPage(score, number, THUMB_WIDTH);
			const fix = suggestFix(look);
			looks.push(look);
			found.sizes.push(size);
			found.fixes.push({ ...fix, box: contentBox(ink, fix.turn, fix.angle) });
			found.pictures.push(picture);
		}
		found.wrong = wrongPages(looks);
		if (!found.wrong.length) for (const picture of found.pictures.splice(0)) picture.width = picture.height = 0;
		return found;
	} finally {
		await score.destroy();
	}
}

/** Draws a page as it will be, from its picture as it is. */
export function drawPlan(canvas: HTMLCanvasElement, picture: HTMLCanvasElement, size: Size, plan: PagePlan) {
	const scale = picture.width / size.width;
	canvas.width = Math.round(plan.width * scale);
	canvas.height = Math.round(plan.height * scale);
	const context = canvas.getContext('2d')!;
	context.imageSmoothingQuality = 'high';
	context.fillStyle = 'white';
	context.fillRect(0, 0, canvas.width, canvas.height);
	const [a, b, c, d, e, f] = plan.matrix;
	context.setTransform(a, b, c, d, e * scale, f * scale);
	context.drawImage(picture, 0, 0);
}

/** The straightened PDF. `data`: the very bytes that were measured, where they are still at hand. */
export async function straightPdf(fileId: string, plans: PagePlan[], data?: Uint8Array): Promise<Blob> {
	let bytes: Uint8Array | ArrayBuffer | undefined = data;
	if (!bytes) {
		const response = await fetch(`/api/noten/${encodeURIComponent(fileId)}`);
		if (!response.ok) throw new Error(`Reading ${fileId} failed: ${response.status}`);
		bytes = await response.arrayBuffer();
	}
	const { PDFDocument } = await import('@cantoo/pdf-lib');
	// Copy-protected publisher PDFs open with the empty password.
	const source = await PDFDocument.load(bytes, { password: '' });
	// Replaced in Drive since it was measured: the plans belong to other pages.
	if (source.getPageCount() !== plans.length) throw new Error(`${fileId} has ${source.getPageCount()} pages, not ${plans.length}`);
	return new Blob([(await fixPdf(source, plans)) as BlobPart], { type: 'application/pdf' });
}
