import { openScore, renderPage, type OpenScore } from './score-reader.ts';
import { smallPicture } from './split-sheet.ts';

/**
 * Where a piece's notes print its title, composer and arranger, on one picture for an assistant:
 * on the left the tops of a part's first page and of the score's second, large enough for small
 * print; on the right the score's whole first page, which may be a cover.
 */

const WIDTH = 720;
/** As much of a page's top as is shown, against its width. */
const TOP = 0.42;
const HEIGHT = Math.round(WIDTH * TOP);
const GAP = 6;
/** Drawn larger first: scans in pure black and white only become readable greys when made smaller. */
const DRAWN = 2;

interface Shot {
	score: OpenScore;
	page: number;
}

export async function drawTitlePicture({ part, score }: { part?: string; score?: string }): Promise<Blob> {
	const open: OpenScore[] = [];
	const read = async (fileId: string | undefined) => {
		if (!fileId) return null;
		const file = await openScore(fileId);
		open.push(file);
		return file;
	};
	try {
		const [single, full] = [await read(part), await read(score)];
		const shots = (file: OpenScore | null, ...pages: number[]): Shot[] => (file ? pages.filter((page) => page <= file.doc.numPages).map((page) => ({ score: file, page })) : []);
		const tops = [...shots(single, 1), ...shots(full, 2, 3), ...shots(single, 2)].slice(0, 2);
		const page = document.createElement('canvas');
		const draw = async ({ score: file, page: number }: Shot) => renderPage(file, number, page, (WIDTH * DRAWN) / (window.devicePixelRatio || 1));

		const sheet = document.createElement('canvas');
		const context = sheet.getContext('2d')!;
		const rows = Math.max(tops.length, full ? 2 : 1);
		const height = rows * (HEIGHT + GAP) - GAP;
		const left = tops.length ? WIDTH + GAP : 0;
		// The whole page first: how wide it gets decides the picture's size.
		if (full) await draw({ score: full, page: 1 });
		const scale = full ? Math.min(WIDTH / page.width, height / page.height) : 0;
		const [w, h] = [Math.round(page.width * scale), Math.round(page.height * scale)];
		sheet.width = full ? left + w : WIDTH;
		sheet.height = height;
		context.fillStyle = 'white';
		context.fillRect(0, 0, sheet.width, height);
		context.imageSmoothingQuality = 'high';
		if (full) context.drawImage(page, 0, 0, page.width, page.height, left, 0, w, h);
		for (const [row, shot] of tops.entries()) {
			await draw(shot);
			const shown = Math.min(page.height, page.width * TOP);
			context.drawImage(page, 0, 0, page.width, shown, 0, row * (HEIGHT + GAP), WIDTH, (shown * WIDTH) / page.width);
		}
		context.fillStyle = '#c33';
		if (full && left) context.fillRect(WIDTH, 0, GAP, height);
		if (tops.length > 1) context.fillRect(0, HEIGHT, WIDTH, GAP);
		page.width = page.height = 0;
		return await smallPicture(sheet);
	} finally {
		await Promise.all(open.map((file) => file.destroy()));
	}
}
