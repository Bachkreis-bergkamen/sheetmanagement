import type { PDFDocument } from '@cantoo/pdf-lib';

/**
 * Pages cut and joined in the browser: Workers on the free plan have too little CPU for it.
 * The PDF library loads with the first use.
 */
const library = () => import('@cantoo/pdf-lib');

const blobOf = async (doc: PDFDocument) => new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });

export async function openPdf(bytes: ArrayBuffer): Promise<PDFDocument> {
	return (await library()).PDFDocument.load(bytes, { password: '' });
}

/** A new PDF of some pages (indices from 0) of another. */
export async function cutPages(source: PDFDocument, pages: number[]): Promise<Blob> {
	const doc = await (await library()).PDFDocument.create();
	for (const page of await doc.copyPages(source, pages)) doc.addPage(page);
	return blobOf(doc);
}

/** Several PDFs as one, in their order. They are read one after the other, so a phone's memory holds one at a time. */
export async function joinPdfs<F>(files: F[], read: (file: F) => Promise<ArrayBuffer>): Promise<Blob> {
	const doc = await (await library()).PDFDocument.create();
	for (const file of files) {
		const source = await openPdf(await read(file));
		for (const page of await doc.copyPages(source, source.getPageIndices())) doc.addPage(page);
	}
	return blobOf(doc);
}
