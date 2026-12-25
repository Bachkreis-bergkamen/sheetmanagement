import { standInView } from '#lib/server/stand-ins.ts';
import type { PageServerLoad } from './$types';

/** What someone helping out at a concert needs (#620), from their personal link: the signed link is the proof. */
export const load: PageServerLoad = async ({ params, setHeaders }) => {
	// Nobody else's business: not for search engines or caches, nor for the pages a link leads on to.
	setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	return { found: await standInView(params.token), token: params.token };
};
