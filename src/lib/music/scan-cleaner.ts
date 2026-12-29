import type { CleanImage } from './scan-fix.ts';
import { pictureOf } from './scan-clean.ts';
import type { Ink } from './scan-look.ts';

/** The browser's side of cleaning scans: hands pages to the worker, one at a time. */

export interface CleanJob {
	id: number;
	rgba: Uint8ClampedArray<ArrayBuffer>;
	width: number;
	height: number;
	pictureWidth: number;
	/** How wide the page is drawn to be measured. */
	lookWidth: number;
}

interface Pixels {
	width: number;
	height: number;
	rgba: Uint8ClampedArray<ArrayBuffer>;
}

export interface CleanAnswer {
	id: number;
	/** Missing for a page in colour. */
	page?: CleanImage & { dirty: boolean; ink: Ink; picture: Pixels };
	error?: string;
}

/** A page cleaned, and small to look at. */
export interface CleanedPage extends CleanImage {
	/** Whether it needed it. */
	dirty: boolean;
	/** What is left on it, to measure. */
	ink: Ink;
	picture: HTMLCanvasElement;
}

function canvasOf({ width, height, rgba }: Pixels): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	canvas.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
	return canvas;
}

/** Cleans pages in a worker until closed. */
export function openCleaner() {
	const worker = new Worker(new URL('./scan-clean.worker.ts', import.meta.url), { type: 'module' });
	let jobs = 0;
	return {
		clean(rgba: Uint8ClampedArray<ArrayBuffer>, width: number, height: number, pictureWidth: number, lookWidth: number): Promise<CleanedPage | null> {
			const id = ++jobs;
			return new Promise((resolve, reject) => {
				const listening = new AbortController();
				const { signal } = listening;
				worker.addEventListener(
					'message',
					({ data }: MessageEvent<CleanAnswer>) => {
						if (data.id !== id) return;
						listening.abort();
						if (data.error) reject(new Error(data.error));
						else resolve(data.page ? { ...data.page, picture: canvasOf(data.page.picture) } : null);
					},
					{ signal }
				);
				worker.addEventListener(
					'error',
					(event) => {
						listening.abort();
						reject(new Error(event.message || 'The cleaning worker failed'));
					},
					{ signal }
				);
				const job: CleanJob = { id, rgba, width, height, pictureWidth, lookWidth };
				worker.postMessage(job, [rgba.buffer]);
			});
		},
		close: () => worker.terminate()
	};
}

export type Cleaner = ReturnType<typeof openCleaner>;

/** A cleaned page in its full size, for looking closely. */
export async function unpackClean({ width, height, data }: CleanImage): Promise<HTMLCanvasElement> {
	const bits = new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
	return canvasOf(pictureOf({ width, height, bits }, width));
}
