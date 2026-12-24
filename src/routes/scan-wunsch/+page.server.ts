import { scanWishView, sendScanWish } from '#lib/server/scan-wishes.ts';
import type { Actions, PageServerLoad } from './$types';

/** Asking the scanning team for music the archive lacks; the logic is in #lib/server/scan-wishes. */
export const load: PageServerLoad = ({ locals, url }) => scanWishView(locals, url);

export const actions: Actions = {
	default: ({ locals, request }) => sendScanWish(locals, request)
};
