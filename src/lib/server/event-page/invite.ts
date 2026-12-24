import type { ShownEvent } from '#lib/events/schedule.ts';
import { invitationTo } from '#lib/print/invitation.ts';
import { orchestra } from '#lib/server/env.ts';
import type { Library } from '#lib/server/library.ts';
import { publicDetails, publicFeed, publishedIds } from '#lib/server/public-concerts.ts';
import { concertOnWebsite, openWebsite } from '#lib/server/website-texts.ts';

/**
 * What members invite friends and family with (#608). Only once an organiser published the
 * concert: until then its date, place and programme aren't for outside. Read from the public
 * feed, so nothing gets out that isn't in there.
 */
export async function eventInvite(event: ShownEvent, library: Library) {
	if (event.type !== 'konzert' || event.past || event.tentative || !(await publishedIds()).has(event.id)) return null;
	const concert = publicFeed(library, new Set([event.id]), await publicDetails()).upcoming[0];
	if (!concert) return null;
	const { cover, colours } = orchestra();
	return { invitation: invitationTo(concert, event.date), cover, accentDark: colours.dark };
}

/** Where visitors see a published concert (#631), past ones too; null while the website isn't open to everyone. */
export async function visitorPage(id: string, library: Library): Promise<string | null> {
	if (!(await openWebsite())) return null;
	const published = await publishedIds();
	if (!published.has(id)) return null;
	// All of them: a concert's address depends on the others with its name.
	const { upcoming, past } = publicFeed(library, published);
	return concertOnWebsite([...upcoming, ...past].find((concert) => concert.id === id)?.slug);
}
