/**
 * Reads the text lines of a score's first pages in the browser with pdf.js, loaded only
 * when someone clicks "Aus den Noten lesen". The PDF comes through the app's proxy
 * (/api/noten), which only streams it: the Worker does no PDF work on the free plan's
 * small CPU budget. Scans without a text layer give no lines.
 */

import type { OrchestraConfig } from '#lib/config/index.ts';
import type { ScoredVoice } from './instrumentation.ts';
import { voicesFromPage } from './score-instrumentation.ts';
import type { ScorePage, Word } from './score-names.ts';
// The legacy build: pdf.js 6's modern one uses JavaScript Safari doesn't have yet
// (Math.sumPrecise, Map.getOrInsert, Promise.try), so iPhones, iPads and Macs showed no pages.
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

export class ScoreReadError extends Error {
	constructor(readonly reason: 'download' | 'unreadable') {
		super(reason);
		this.name = 'ScoreReadError';
	}
}

/**
 * Text items at about the same height are one line, read left to right. "About" is a third
 * of the text's size, so words of one line that sit a point apart stay together.
 */
export function groupLines(items: { str: string; transform: number[] }[]): string[] {
	const words = items
		.filter((item) => item.str?.trim())
		.map((item) => ({ str: item.str, x: item.transform[4], y: item.transform[5], size: Math.abs(item.transform[3]) || 10 }))
		.sort((a, b) => b.y - a.y);
	const lines: { y: number; size: number; words: typeof words }[] = [];
	for (const word of words) {
		const line = lines.at(-1);
		if (line && Math.abs(line.y - word.y) <= Math.max(line.size, word.size) / 3) line.words.push(word);
		else lines.push({ y: word.y, size: word.size, words: [word] });
	}
	return lines.map((line) =>
		line.words
			.sort((a, b) => a.x - b.x)
			.map((word) => word.str)
			.join(' ')
	);
}

async function fromArchive(fileId: string): Promise<ArrayBuffer> {
	const response = await fetch(`/api/noten/${encodeURIComponent(fileId)}`);
	if (!response.ok) throw new Error(String(response.status));
	return response.arrayBuffer();
}

/** A part's PDF opened with pdf.js; destroy() frees it again. `read` gets the file from elsewhere than the archive. */
export async function openScore(fileId: string, read: (fileId: string) => Promise<ArrayBuffer> = fromArchive) {
	let data: ArrayBuffer;
	try {
		data = await read(fileId);
	} catch {
		throw new ScoreReadError('download');
	}
	try {
		const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
		pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
		// Copy-protected publisher PDFs open with the empty password, like for merging (#80).
		// Scans are often JBIG2 images, which need pdf.js's WebAssembly decoders (vite.config.ts).
		const task = pdfjs.getDocument({ data, password: '', wasmUrl: '/pdfjs-wasm/' });
		const doc = await task.promise;
		return { doc, destroy: () => task.destroy() };
	} catch {
		throw new ScoreReadError('unreadable');
	}
}

export type OpenScore = Awaited<ReturnType<typeof openScore>>;

type TextItem = { str: string; transform: number[]; width: number };

/** The page's printed text with its places as the page is shown, turned pages included. */
async function printedWords(doc: OpenScore['doc'], number: number): Promise<{ lines: string[]; page: ScorePage }> {
	const source = await doc.getPage(number);
	const items = ((await source.getTextContent()).items as TextItem[]).filter((item) => item.str?.trim());
	const view = source.getViewport({ scale: 1 });
	const [a, b, c, d, e, f] = view.transform as number[];
	const words = items.flatMap(({ str, transform: [ta, tb, tc, td, te, tf], width }): Word[] => {
		// Text running up the page (a copyright note at the edge) names no staff.
		if (Math.abs(b * ta + d * tb) > Math.abs(a * ta + c * tb)) return [];
		const height = Math.hypot(a * tc + c * td, b * tc + d * td);
		const [x, y] = [a * te + c * tf + e, b * te + d * tf + f];
		return [{ text: str, x0: x, y0: y - height, x1: x + width, y1: y }];
	});
	return { lines: groupLines(items), page: { width: view.width, height: view.height, words } };
}

/** The text lines of the first pages: title, composer, arranger. A scan without a text layer has none. */
export async function readScoreLines(score: OpenScore, pages = 2): Promise<string[]> {
	const lines: string[] = [];
	for (let number = 1; number <= Math.min(pages, score.doc.numPages); number++) lines.push(...(await printedWords(score.doc, number)).lines);
	return lines;
}

const MAX_PIXELS = 8_000_000;

/** A page's size at scale 1 (PDF points), for fitting it to the screen. */
export async function pageSize({ doc }: OpenScore, number: number): Promise<{ width: number; height: number }> {
	const { width, height } = (await doc.getPage(number)).getViewport({ scale: 1 });
	return { width, height };
}

/**
 * Draws one page into a canvas, scaled to the given CSS width and sharp on high-density
 * screens. For looking at scans the reader can't read (#manual entry).
 */
export async function renderPage({ doc }: OpenScore, number: number, canvas: HTMLCanvasElement, width: number, most = MAX_PIXELS): Promise<void> {
	const page = await doc.getPage(number);
	const base = page.getViewport({ scale: 1 });
	// Sharp on high-density screens, but not past what phones draw: iOS leaves a canvas over
	// about 16 million pixels (or too many large ones together) blank.
	const height = (width * base.height) / base.width;
	const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(most / (width * height)));
	const viewport = page.getViewport({ scale: (width / base.width) * ratio });
	canvas.width = Math.floor(viewport.width);
	canvas.height = Math.floor(viewport.height);
	canvas.style.width = `${width}px`;
	await page.render({ canvas, viewport }).promise;
}

/** How much of a page its pictures cover, by the PDF's own drawing commands: a scan is one picture as large as the page. */
export async function pictureShare({ doc }: OpenScore, number: number): Promise<number> {
	const { OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs');
	const page = await doc.getPage(number);
	const { fnArray, argsArray } = await page.getOperatorList();
	const [left, bottom, right, top] = page.view;
	// Only how large things get matters, so of each movement its scale in area is enough.
	let scale = 1;
	const saved: number[] = [];
	let covered = 0;
	const by = (matrix?: ArrayLike<number> | null) => {
		if (matrix) scale *= Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]);
	};
	fnArray.forEach((operator, i) => {
		if (operator === OPS.save) saved.push(scale);
		else if (operator === OPS.restore || operator === OPS.paintFormXObjectEnd) scale = saved.pop() ?? 1;
		else if (operator === OPS.transform) by(argsArray[i]);
		else if (operator === OPS.paintFormXObjectBegin) {
			saved.push(scale);
			by(argsArray[i][0]);
		} else if (operator === OPS.paintImageXObject || operator === OPS.paintImageMaskXObject || operator === OPS.paintInlineImageXObject) covered += scale;
	});
	return covered / ((right - left) * (top - bottom));
}

/** A page is drawn this high for text recognition: about 240 dpi on A4. */
const OCR_HEIGHT = 2800;
/** How far into the page the names beside the staves reach; further in, notes are read as letters. */
const NAMES_STRIP = 0.2;
/** Music starts within the first pages: after a cover, a title page and a preface. */
const NAMES_PAGES = 4;
/** The list of parts stands on the cover or behind it. */
const LIST_PAGES = 2;

/**
 * Text recognition for scans without a text layer (#249), in the browser with Tesseract. Loaded
 * on first use, from our own address (text-engine.ts); the score itself never leaves the browser. One for many scores; close() when done.
 */
export async function createTextRecognition() {
	const [{ PSM }, { textEngine }] = await Promise.all([import('tesseract.js'), import('./text-engine.ts')]);
	const worker = await textEngine();
	return {
		/** The words of a page, or of its left strip only, where the staves are named. */
		async words(score: OpenScore, number: number, strip: boolean): Promise<ScorePage> {
			const { width, height } = await pageSize(score, number);
			const page = document.createElement('canvas');
			await renderPage(score, number, page, (OCR_HEIGHT * Math.min(1, width / height)) / (window.devicePixelRatio || 1));
			let source = page;
			if (strip) {
				source = document.createElement('canvas');
				source.width = Math.round(page.width * NAMES_STRIP);
				source.height = page.height;
				source.getContext('2d')!.drawImage(page, 0, 0);
			}
			// The names stand apart from each other: looked for as such, not as lines of a text.
			await worker.setParameters({ tessedit_pageseg_mode: strip ? PSM.SPARSE_TEXT : PSM.AUTO });
			const { data } = await worker.recognize(source, {}, { blocks: true, text: false });
			const words = (data.blocks ?? [])
				.flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)))
				.map(({ text, confidence, bbox }): Word => ({ text, confidence, ...bbox }));
			return { width: page.width, height: page.height, words };
		},
		close: () => worker.terminate()
	};
}

export type TextRecognition = Awaited<ReturnType<typeof createTextRecognition>>;

export interface ReadVoices {
	voices: ScoredVoice[];
	/** The score has a text layer; without one, only text recognition reads it. */
	printed: boolean;
	/** Text recognition was used. */
	recognised: boolean;
}

/** Whether a page is a picture, to recognise text in: a scan, also one with a printed note at the edge. */
async function isPicture({ doc }: OpenScore, number: number): Promise<boolean> {
	const { OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs');
	const { fnArray } = await (await doc.getPage(number)).getOperatorList();
	return fnArray.some((fn: number) => fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject);
}

/**
 * The Besetzung a score names on its first pages (#249): from the printed text, else by text
 * recognition when it's given. First page by page the names beside the staves, quick to
 * recognise; a cover's list of parts needs the whole page.
 */
export async function readVoices(score: OpenScore, config: OrchestraConfig, recognition?: () => Promise<TextRecognition>): Promise<ReadVoices> {
	const pages = Math.min(NAMES_PAGES, score.doc.numPages);
	let printed = false;
	for (let number = 1; number <= pages; number++) {
		const { page } = await printedWords(score.doc, number);
		printed ||= page.words.length > 0;
		const found = voicesFromPage(page, config);
		if (found) return { voices: found.voices, printed, recognised: false };
	}
	if (!recognition) return { voices: [], printed, recognised: false };

	let reader: TextRecognition | undefined;
	for (let number = 1; number <= pages; number++) {
		if (!(await isPicture(score, number))) continue;
		reader ??= await recognition();
		const staves = voicesFromPage(await reader.words(score, number, true), config);
		if (staves?.kind === 'staves') return { voices: staves.voices, printed, recognised: true };
		const list = number <= LIST_PAGES ? voicesFromPage(await reader.words(score, number, false), config) : undefined;
		if (list) return { voices: list.voices, printed, recognised: true };
	}
	return { voices: [], printed, recognised: !!reader };
}
