import { cleanScan, greyOf, pictureOf } from './scan-clean.ts';
import { inkOf } from './scan-look.ts';
import type { CleanAnswer, CleanJob } from './scan-cleaner.ts';

/** Cleans pages off the main thread: one takes most of a second, and the dialog has to stay alive meanwhile. */
addEventListener('message', async ({ data: { id, rgba, width, height, pictureWidth, lookWidth } }: MessageEvent<CleanJob>) => {
	const answer = (message: CleanAnswer, transfer: Transferable[] = []) => postMessage(message, { transfer });
	try {
		const grey = greyOf(rgba);
		if (!grey) return answer({ id });
		const page = cleanScan(grey, width, height);
		const data = new Uint8Array(await new Response(new Blob([page.bits]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
		const picture = pictureOf(page, pictureWidth);
		const look = pictureOf(page, lookWidth);
		const ink = inkOf(look.rgba, look.width, look.height);
		answer({ id, page: { width, height, data, dirty: page.dirty, ink, picture } }, [data.buffer, ink.xs.buffer, ink.ys.buffer, picture.rgba.buffer]);
	} catch (error) {
		answer({ id, error: String(error) });
	}
});
