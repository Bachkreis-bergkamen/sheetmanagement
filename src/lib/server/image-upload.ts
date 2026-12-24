import { imageType, PHOTO_MAX_BYTES, THUMB_MAX_BYTES } from '#lib/album/album.ts';
import * as t from '#lib/i18n/texts.ts';

/**
 * Images the browser made smaller before sending (resize.ts), for the album and the lent
 * instruments: each one as "photo", "thumb" and "size", in the same order. Checked by their bytes,
 * not by what the browser called them.
 */
export interface SentImage {
	full: Uint8Array;
	thumb: Uint8Array;
	fullType: string;
	thumbType: string;
	width: number;
	height: number;
}

export type ImageProblem = 'none' | 'too-many' | 'bad-file';

export async function readImages(data: FormData, max: number): Promise<{ images: SentImage[]; bytes: number } | { problem: ImageProblem }> {
	const [fulls, thumbs, sizes] = [data.getAll('photo'), data.getAll('thumb'), data.getAll('size')];
	if (!fulls.length) return { problem: 'none' };
	if (fulls.length > max) return { problem: 'too-many' };
	if (thumbs.length !== fulls.length || sizes.length !== fulls.length) return { problem: 'bad-file' };

	const images: SentImage[] = [];
	for (const [i, full] of fulls.entries()) {
		const thumb = thumbs[i];
		const size = sizeOf(sizes[i]);
		if (!(full instanceof File) || !(thumb instanceof File) || !size || !full.size || !thumb.size || full.size > PHOTO_MAX_BYTES || thumb.size > THUMB_MAX_BYTES) {
			return { problem: 'bad-file' };
		}
		const [fullBytes, thumbBytes] = [new Uint8Array(await full.arrayBuffer()), new Uint8Array(await thumb.arrayBuffer())];
		const [fullType, thumbType] = [imageType(fullBytes), imageType(thumbBytes)];
		if (!fullType || !thumbType) return { problem: 'bad-file' };
		images.push({ full: fullBytes, thumb: thumbBytes, fullType, thumbType, ...size });
	}
	return { images, bytes: images.reduce((sum, image) => sum + image.full.length + image.thumb.length, 0) };
}

/** What the page says about it. */
export const imageProblem = (problem: ImageProblem, max: number) =>
	problem === 'none' ? t.album.problems.noFiles : problem === 'too-many' ? t.album.problems.tooMany(max) : t.album.problems.badFile;

/** "1600,1067" → the photo's size; null for anything else. */
function sizeOf(value: FormDataEntryValue | undefined): { width: number; height: number } | null {
	const match = typeof value === 'string' ? /^(\d{1,5}),(\d{1,5})$/.exec(value) : null;
	if (!match) return null;
	const [width, height] = [Number(match[1]), Number(match[2])];
	return width > 0 && height > 0 && width <= 10_000 && height <= 10_000 ? { width, height } : null;
}
