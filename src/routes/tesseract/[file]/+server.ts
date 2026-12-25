import { error, redirect } from '@sveltejs/kit';
import english from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';
import plain from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import relaxed from 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js?url';
import simd from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';
import type { RequestHandler } from './$types';

/**
 * Tesseract loads its engine, one of three by what the processor can do, and the language data by
 * name from one folder (src/lib/music/text-engine.ts). Vite bundles them under hashed names, so
 * this folder only points to them, like /pdfjs-wasm.
 */
const FILES: Record<string, string> = {
	'tesseract-core-relaxedsimd-lstm.wasm.js': relaxed,
	'tesseract-core-simd-lstm.wasm.js': simd,
	'tesseract-core-lstm.wasm.js': plain,
	'eng.traineddata.gz': english
};

export const GET: RequestHandler = ({ params }) => {
	const url = FILES[params.file];
	if (!url) error(404, 'Not found');
	redirect(302, url);
};
