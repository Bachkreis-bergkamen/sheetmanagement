/**
 * One PDF of what a member chose, in their order: photos of pages, PDFs, or both. Made in the
 * browser, as Workers have too little CPU for it; the PDF library loads with the first use.
 */

/** Sharp enough to print a page in A4 (about 200 dpi), at a few hundred KB each. */
const PHOTO_EDGE = 2400;
const A4_SHORT = 595.28;

export const isPdfFile = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

/** The photo upright as a JPEG; redrawing it also leaves behind what the camera wrote into it, the place included. */
async function jpeg(file: File): Promise<{ bytes: ArrayBuffer; width: number; height: number }> {
	const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
	try {
		const factor = Math.min(1, PHOTO_EDGE / Math.max(image.width, image.height));
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(image.width * factor);
		canvas.height = Math.round(image.height * factor);
		const context = canvas.getContext('2d');
		if (!context) throw new Error('No 2D canvas');
		context.imageSmoothingQuality = 'high';
		context.drawImage(image, 0, 0, canvas.width, canvas.height);
		const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.82));
		if (!blob) throw new Error('Encoding failed');
		return { bytes: await blob.arrayBuffer(), width: canvas.width, height: canvas.height };
	} finally {
		image.close();
	}
}

/** Throws for a file that is neither a picture nor a readable PDF. */
export async function pagesPdf(files: File[]): Promise<{ pdf: Blob; pages: number }> {
	const { PDFDocument } = await import('@cantoo/pdf-lib');
	const load = async (file: File) => PDFDocument.load(await file.arrayBuffer(), { password: '' });
	// A single PDF goes as it is.
	if (files.length === 1 && isPdfFile(files[0])) return { pdf: files[0], pages: (await load(files[0])).getPageCount() };
	const doc = await PDFDocument.create();
	// One after the other, so a phone's memory holds one photo at a time.
	for (const file of files) {
		if (isPdfFile(file)) {
			const source = await load(file);
			for (const page of await doc.copyPages(source, source.getPageIndices())) doc.addPage(page);
			continue;
		}
		const photo = await jpeg(file);
		const image = await doc.embedJpg(photo.bytes);
		// As wide as A4 on its short side, so it prints and reads like the other parts.
		const scale = A4_SHORT / Math.min(photo.width, photo.height);
		const [width, height] = [photo.width * scale, photo.height * scale];
		doc.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
	}
	return { pdf: new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' }), pages: doc.getPageCount() };
}
