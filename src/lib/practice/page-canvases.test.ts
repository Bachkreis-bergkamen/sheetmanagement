import { describe, expect, it } from 'vitest';
import { PageCanvases, type Drawing } from './page-canvases.ts';

type Part = { name: string };

/** A drawing that records what it draws; each page takes a moment, so overlapping draws would show. */
function recorder() {
	const calls: string[] = [];
	let running = 0;
	let most = 0;
	const drawing: Drawing<Part> = {
		pageSize: async (part, number) => {
			calls.push(`size ${part.name} ${number}`);
			return { width: 100 * number, height: 200 };
		},
		renderPage: async (part, number, canvas, width) => {
			calls.push(`draw ${part.name} ${number}@${width}`);
			running++;
			most = Math.max(most, running);
			await new Promise((done) => setTimeout(done));
			running--;
		}
	};
	return { drawing, calls, most: () => most };
}

const canvas = () => ({}) as HTMLCanvasElement;

describe('PageCanvases', () => {
	it('draws a page at a width once and hands out the same canvas after', async () => {
		const { drawing, calls } = recorder();
		const pages = new PageCanvases(drawing, canvas);
		const part = { name: 'a' };
		pages.open(part);
		const first = pages.canvas(part, 1, 300);
		expect(await pages.canvas(part, 1, 300)).toBe(await first);
		expect(calls.filter((call) => call.startsWith('draw'))).toEqual(['draw a 1@300']);
	});

	it('draws one page at a time', async () => {
		const { drawing, most } = recorder();
		const pages = new PageCanvases(drawing, canvas);
		const part = { name: 'a' };
		pages.open(part);
		const all = Promise.all([1, 2, 3].map((number) => pages.canvas(part, number, 300)));
		await all;
		expect(most()).toBe(1);
	});

	it('keeps only the last few pages', async () => {
		const { drawing, calls } = recorder();
		const pages = new PageCanvases(drawing, canvas);
		const part = { name: 'a' };
		pages.open(part);
		for (const number of [1, 2, 3]) {
			const drawn = pages.canvas(part, number, 300, 2);
			await drawn;
		}
		const again = pages.canvas(part, 1, 300, 2);
		await again;
		expect(calls.filter((call) => call === 'draw a 1@300')).toHaveLength(2);
	});

	it("doesn't keep a page of the part before, still drawing when the next opens", async () => {
		const { drawing, calls } = recorder();
		const pages = new PageCanvases(drawing, canvas);
		const [a, b] = [{ name: 'a' }, { name: 'b' }];
		pages.open(a);
		const late = pages.canvas(a, 1, 300);
		pages.open(b);
		await late;
		const fresh = pages.canvas(a, 1, 300);
		await fresh;
		expect(calls.filter((call) => call === 'draw a 1@300')).toHaveLength(2);
	});

	it('measures each page once and lays two side by side by their widths', async () => {
		const { drawing, calls } = recorder();
		const pages = new PageCanvases(drawing, canvas);
		const part = { name: 'a' };
		pages.open(part);
		const { size, shares } = await pages.sheet(part, [1, 2]);
		await pages.sheet(part, [2]);
		expect(size).toEqual({ width: 300, height: 200 });
		expect(shares).toEqual([1 / 3, 2 / 3]);
		expect(calls).toEqual(['size a 1', 'size a 2']);
	});

	it('draws each page of a sheet at its share of the width', async () => {
		const { drawing, calls } = recorder();
		const pages = new PageCanvases(drawing, canvas);
		const part = { name: 'a' };
		pages.open(part);
		const both = pages.canvases(part, [1, 2], 600, [1 / 3, 2 / 3]);
		await both;
		expect(calls).toEqual(['draw a 1@200', 'draw a 2@400']);
	});
});
