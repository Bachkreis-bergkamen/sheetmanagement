import { imageType } from '#lib/album/album.ts';
import { photoFiles } from './album.ts';
import { MemoryPhotoFiles, type PhotoFiles } from './album-store.ts';
import { isDemo } from './env.ts';
import { demoState } from './feature-store.ts';

/**
 * Pictures of pages the browser drew for an assistant to read over MCP (part-splits.ts,
 * title-pages.ts). Workers can't open PDFs. Kept beside the album's images until they are read.
 */

export const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

const demoFiles = demoState(() => new MemoryPhotoFiles());
export const pictureFiles = (): PhotoFiles | null => (isDemo() ? demoFiles() : photoFiles());

export const pictureOf = async (key: string) => (await pictureFiles()?.get(key, 'full')) ?? null;

/** Its type if it is a picture small enough to keep. */
export const pictureType = (image: Uint8Array | null) => (image && image.length <= MAX_PICTURE_BYTES ? imageType(image) : null) || null;

/** One left behind only takes space, so failing here stops nothing. */
export const dropPicture = async (key: string) => {
	await pictureFiles()?.remove(key).catch((cause) => console.error('Removing a picture for the assistant failed:', cause));
};

/** The picture itself, for a tool's answer. */
export async function readPicture(key: string): Promise<{ bytes: Uint8Array; type: string } | null> {
	const picture = await pictureOf(key);
	if (!picture) return null;
	const { body, type } = picture;
	return { bytes: body instanceof Uint8Array ? body : new Uint8Array(await new Response(body).arrayBuffer()), type };
}

/** Pictures per call, and their bytes together: clients take about 1 MB, a third more as base64. */
const MAX_SHOWN = 8;
const SHOWN_BYTES = 600_000;

/** The first ones that fit into one answer, always at least one. */
export function firstPictures<T>(open: T[], bytesOf: (each: T) => number): T[] {
	let bytes = 0;
	const end = open.findIndex((each, i) => i > 0 && (i === MAX_SHOWN || (bytes += bytesOf(open[i - 1])) + bytesOf(each) > SHOWN_BYTES));
	return end < 0 ? open : open.slice(0, end);
}
