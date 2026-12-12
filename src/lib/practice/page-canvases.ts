import { sideBySide } from './page-view.ts';

type Size = { width: number; height: number };

/** How a part's pages are measured and drawn; pdf.js by default, loaded when first needed. */
export type Drawing<S> = {
	pageSize(score: S, number: number): Promise<Size>;
	renderPage(score: S, number: number, canvas: HTMLCanvasElement, width: number): Promise<void>;
};

/**
 * The practice viewer's drawn pages (PracticeScore): kept for the pages next to the one shown,
 * so turning is instant. Drawn one at a time, as pdf.js likes it. A page of the part before,
 * still drawing when the next part opens, is not kept for the new one.
 */
export class PageCanvases<S> {
	#drawn = new Map<string, HTMLCanvasElement>();
	#sizes = new Map<number, Size>();
	#queue: Promise<unknown> = Promise.resolve();
	#score: S | null = null;
	readonly #drawing: Drawing<S>;
	readonly #canvas: () => HTMLCanvasElement;

	constructor(drawing: Drawing<S>, canvas = () => document.createElement('canvas')) {
		this.#drawing = drawing;
		this.#canvas = canvas;
	}

	/** A new part: nothing of the last one is kept. */
	open(score: S) {
		this.#score = score;
		this.#drawn.clear();
		this.#sizes.clear();
	}

	/** A page's own size, unscaled. */
	async size(score: S, number: number) {
		let found = this.#sizes.get(number);
		if (!found) {
			found = await this.#drawing.pageSize(score, number);
			if (score === this.#score) this.#sizes.set(number, found);
		}
		return found;
	}

	/** The sheet for these pages, side by side: its own size and each page's share of its width. */
	async sheet(score: S, numbers: number[]) {
		return sideBySide(await Promise.all(numbers.map((number) => this.size(score, number))));
	}

	/**
	 * One page at one width. Only the last `keep` are kept: phones have little memory for
	 * canvases (two spreads and the one shown, for two pages).
	 */
	canvas(score: S, number: number, width: number, keep = 4): Promise<HTMLCanvasElement> {
		const key = `${number}@${width}`;
		const ready = this.#drawn.get(key);
		if (ready) return Promise.resolve(ready);
		const next = this.#queue.then(async () => {
			const again = this.#drawn.get(key);
			if (again) return again;
			const canvas = this.#canvas();
			await this.#drawing.renderPage(score, number, canvas, width);
			if (score !== this.#score) return canvas;
			this.#drawn.set(key, canvas);
			while (this.#drawn.size > keep) this.#drawn.delete(this.#drawn.keys().next().value!);
			return canvas;
		});
		this.#queue = next.catch(() => {});
		return next;
	}

	/** Each page of a sheet drawn at its share of the sheet's `width`. */
	async canvases(score: S, numbers: number[], width: number, shares: number[], keep?: number) {
		const canvases = [];
		for (const [i, number] of numbers.entries()) canvases.push(await this.canvas(score, number, Math.round(width * shares[i]), keep));
		return canvases;
	}
}

/** pdf.js, loaded with the first page. */
export const pdfDrawing: Drawing<import('#lib/music/score-reader.ts').OpenScore> = {
	async pageSize(score, number) {
		const { pageSize } = await import('#lib/music/score-reader.ts');
		return pageSize(score, number);
	},
	async renderPage(score, number, canvas, width) {
		const { renderPage } = await import('#lib/music/score-reader.ts');
		return renderPage(score, number, canvas, width);
	}
};
