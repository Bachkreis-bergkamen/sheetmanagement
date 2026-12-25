import { inkOf } from './scan-look.ts';
import { renderPage, type OpenScore } from './score-reader.ts';
import { musicLines, type MusicLine } from './staff-lines.ts';

/** Wide enough that the lines of a score's small staves are still apart. */
const WIDTH = 1600;

/** The lines of music on a page of an open part (see musicLines), read off a drawing of its own. */
export async function readMusicLines(score: OpenScore, page: number): Promise<MusicLine[]> {
	const canvas = document.createElement('canvas');
	await renderPage(score, page, canvas, WIDTH / (window.devicePixelRatio || 1));
	const { width, height } = canvas;
	const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height);
	// Freed at once: phones have little memory for canvases.
	canvas.width = canvas.height = 0;
	return musicLines(inkOf(pixels.data, width, height));
}
