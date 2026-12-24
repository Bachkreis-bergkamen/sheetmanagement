import { openScore, pageSize, renderPage, type OpenScore } from './score-reader.ts';
import { wrongPages, type Size } from './scan-fix.ts';
import { inkOf, lookAt, type Ink, type PageLook } from './scan-look.ts';

/** Drawn this wide a staff line is still one or two pixels thick, and a page is measured in a blink. */
const LOOK_WIDTH = 900;
/** What the preview keeps of a page: small enough for a score of a hundred. */
const PREVIEW_WIDTH = 480;

export interface ScannedPage {
	/** As shown, in points. */
	size: Size;
	ink: Ink;
	look: PageLook;
	picture: HTMLCanvasElement;
}

/** Draws one page (from 1) and finds out how it lies. */
export async function scanPage(score: OpenScore, number: number): Promise<ScannedPage> {
	const size = await pageSize(score, number);
	const canvas = document.createElement('canvas');
	await renderPage(score, number, canvas, LOOK_WIDTH / (window.devicePixelRatio || 1));
	const { width, height } = canvas;
	const ink = inkOf(canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height).data, width, height);
	const picture = document.createElement('canvas');
	picture.width = PREVIEW_WIDTH;
	picture.height = Math.round((PREVIEW_WIDTH * height) / width);
	picture.getContext('2d')!.drawImage(canvas, 0, 0, picture.width, picture.height);
	// iOS counts every canvas against a small budget until it is empty.
	canvas.width = canvas.height = 0;
	return { size, ink, look: lookAt(ink), picture };
}

/** The pages of a file that lie on their side or crooked. */
export async function checkScan(fileId: string): Promise<number[]> {
	const score = await openScore(fileId);
	try {
		const looks: PageLook[] = [];
		for (let page = 1; page <= score.doc.numPages; page++) {
			const { look, picture } = await scanPage(score, page);
			picture.width = picture.height = 0;
			looks.push(look);
		}
		return wrongPages(looks);
	} finally {
		await score.destroy();
	}
}
