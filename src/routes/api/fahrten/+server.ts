import { config } from '#lib/config/index.ts';
import { orchestra } from '#lib/server/env.ts';
import { getLibrary } from '#lib/server/library.ts';
import { publicDetails, publicFeed, publishedIds } from '#lib/server/public-concerts.ts';
import { publicTripFeed, TRIPS_FEED_VERSION, tripsForWebsite } from '#lib/server/public-trips.ts';
import type { RequestHandler } from './$types';

/**
 * Published trips as JSON for the orchestra's website (#334), without sign-in: `upcoming` for
 * those ahead or under way, `past` for the Chronik. Any site may read it (CORS), since it holds
 * only what an organiser chose to make public. Their photos come from /api/fotos?fahrt=<id>.
 */
export const GET: RequestHandler = async () => {
	const [library, published, details, { trips, published: publishedTrips }] = await Promise.all([getLibrary(), publishedIds(), publicDetails(), tripsForWebsite()]);
	const feed = publicTripFeed(trips, publishedTrips, publicFeed(library, published, details), library.today, config.locale);
	return new Response(JSON.stringify({ version: TRIPS_FEED_VERSION, orchestra: orchestra().name, ...feed }), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'access-control-allow-origin': '*',
			'cache-control': 'public, max-age=300'
		}
	});
};
