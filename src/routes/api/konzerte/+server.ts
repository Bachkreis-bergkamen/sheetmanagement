import { isOn, orchestra } from '#lib/server/env.ts';
import { votingInFeed } from '#lib/server/favourites.ts';
import { getLibrary } from '#lib/server/library.ts';
import { FEED_VERSION, publicDetails, publicFeed, publishedIds } from '#lib/server/public-concerts.ts';
import { nameTrips, tripsForWebsite } from '#lib/server/public-trips.ts';
import { openSales } from '#lib/server/tickets.ts';
import type { RequestHandler } from './$types';

/**
 * Published concerts as JSON for the orchestra's website (#197), without sign-in: `upcoming`
 * for the next dates, `past` for the Chronik. Any site may read it (CORS), since it holds only
 * what an organiser chose to make public.
 */
export const GET: RequestHandler = async () => {
	const [library, published, details, sales, { trips, published: publishedTrips }] = await Promise.all([getLibrary(), publishedIds(), publicDetails(), isOn('tickets') ? openSales() : new Set<string>(), tripsForWebsite()]);
	const feed = publicFeed(library, published, details);
	nameTrips(feed, trips, publishedTrips);
	// Tickets on sale through /api/karten/<id> (docs/tickets-plan.md): the website links to its own sale page.
	// A concert another ensemble organises sells elsewhere: the website shows its ticket link instead.
	for (const concert of feed.upcoming) if (sales.has(concert.id) && !concert.organizer) concert.tickets = true;
	// The audience chooses its favourite piece there (#668), from the concert's start until the next evening.
	for (const concert of [...feed.upcoming, ...feed.past]) {
		const voting = votingInFeed(library.concertsById.get(concert.id));
		if (voting) concert.voting = voting;
	}
	return new Response(JSON.stringify({ version: FEED_VERSION, orchestra: orchestra().name, ...feed }), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'access-control-allow-origin': '*',
			'cache-control': 'public, max-age=300'
		}
	});
};
