import workerPath from 'tesseract.js/dist/worker.min.js?url';

/**
 * Tesseract, which reads text in pictures, wholly from our own address (#636): its worker, its
 * engine and the language data (src/routes/tesseract), about 7 MB, loaded on first use. It needs
 * no other host, so it works where a school's network blocks them.
 */
export async function textEngine() {
	const { createWorker, OEM } = await import('tesseract.js');
	return createWorker('eng', OEM.LSTM_ONLY, {
		workerPath,
		// Not through a blob: URL, which the script policy would have to allow for everything.
		workerBlobURL: false,
		corePath: `${location.origin}/tesseract`,
		langPath: `${location.origin}/tesseract`
	});
}
