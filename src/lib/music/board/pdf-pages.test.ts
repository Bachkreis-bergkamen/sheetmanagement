import { PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { cutPages, joinPdfs, openPdf } from './pdf-pages.ts';

/** A PDF whose pages can be told apart by their width. */
async function pdf(...widths: number[]): Promise<ArrayBuffer> {
	const doc = await PDFDocument.create();
	for (const width of widths) doc.addPage([width, 500]);
	return new Uint8Array(await doc.save()).buffer;
}
const widths = async (blob: Blob) => (await PDFDocument.load(await blob.arrayBuffer())).getPages().map((page) => page.getWidth());

describe('cutPages', () => {
	it('takes the pages asked for, and leaves the source as it is', async () => {
		const source = await openPdf(await pdf(100, 200, 300));
		const cut = await cutPages(source, [1, 2]);
		expect(cut.type).toBe('application/pdf');
		expect(await widths(cut)).toEqual([200, 300]);
		expect(source.getPageCount()).toBe(3);
	});
});

describe('joinPdfs', () => {
	it('joins all pages in the order of the files', async () => {
		const files = { one: [100, 200], two: [300] };
		expect(await widths(await joinPdfs<keyof typeof files>(['two', 'one'], (name) => pdf(...files[name])))).toEqual([300, 100, 200]);
	});

	it('fails when a file cannot be read, so nothing half is uploaded', async () => {
		await expect(joinPdfs(['gone'], () => Promise.reject(new Error('weg')))).rejects.toThrow('weg');
	});
});
