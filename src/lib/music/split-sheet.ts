import { MAX_SHEET_PAGES } from './board/split-proposal.ts';
import { openScore, renderPage } from './score-reader.ts';

/**
 * The tops of a file's pages on one picture, where parts print their name: small enough for an
 * assistant to read a whole pile of parts at the cost of one image. Drawn in the browser, as
 * Workers have too little CPU for PDFs.
 */

const COLUMNS = 3;
const CELL = 420;
/** As much of a page as is shown, against its width: about the upper quarter of A4. */
const TOP = 0.34;
const GAP = 6;
/** Drawn larger first: scans in pure black and white only become readable greys when made smaller. */
const DRAWN = 2;

export interface SplitSheet {
	pages: number;
	/** Null for a single page, where there is nothing to cut. */
	image: Blob | null;
}

const blobOf = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.6));

/** A small picture of a canvas, which is emptied. */
export async function smallPicture(canvas: HTMLCanvasElement): Promise<Blob> {
	// Safari writes no WebP and gives a PNG instead, which is far larger than a JPEG.
	const webp = await blobOf(canvas, 'image/webp');
	const image = webp?.type === 'image/webp' ? webp : await blobOf(canvas, 'image/jpeg');
	canvas.width = canvas.height = 0;
	if (!image) throw new Error('The browser gave no picture.');
	return image;
}

export async function drawSplitSheet(fileId: string): Promise<SplitSheet> {
	const score = await openScore(fileId);
	try {
		const pages = score.doc.numPages;
		if (pages < 2 || pages > MAX_SHEET_PAGES) return { pages, image: null };
		const height = Math.round(CELL * TOP);
		const sheet = document.createElement('canvas');
		const columns = Math.min(COLUMNS, pages);
		sheet.width = columns * (CELL + GAP) - GAP;
		sheet.height = Math.ceil(pages / columns) * (height + GAP) - GAP;
		const context = sheet.getContext('2d')!;
		context.fillStyle = '#c33';
		context.fillRect(0, 0, sheet.width, sheet.height);
		// What the last row leaves free is paper, not a block of colour.
		const last = pages % columns;
		if (last) {
			context.fillStyle = 'white';
			context.fillRect(last * (CELL + GAP), sheet.height - height, sheet.width, height);
		}
		context.imageSmoothingQuality = 'high';
		const page = document.createElement('canvas');
		for (let i = 0; i < pages; i++) {
			await renderPage(score, i + 1, page, (CELL * DRAWN) / (window.devicePixelRatio || 1));
			const [x, y] = [(i % columns) * (CELL + GAP), Math.floor(i / columns) * (height + GAP)];
			const shown = Math.min(page.height, page.width * TOP);
			context.fillStyle = 'white';
			context.fillRect(x, y, CELL, height);
			context.drawImage(page, 0, 0, page.width, shown, x, y, CELL, (shown * CELL) / page.width);
			context.font = 'bold 18px sans-serif';
			const label = String(i + 1);
			const width = context.measureText(label).width + 12;
			context.fillStyle = '#ffe14d';
			context.fillRect(x + CELL - width, y + height - 24, width, 24);
			context.fillStyle = 'black';
			context.fillText(label, x + CELL - width + 6, y + height - 6);
		}
		page.width = page.height = 0;
		return { pages, image: await smallPicture(sheet) };
	} finally {
		await score.destroy();
	}
}
