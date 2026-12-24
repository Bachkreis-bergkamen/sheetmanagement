import type { ShownEvent } from '#lib/events/schedule.ts';
import { invitationTo } from '#lib/print/invitation.ts';
import { orchestra } from '#lib/server/env.ts';
import type { Library } from '#lib/server/library.ts';
import { publicDetails, publicFeed, publishedIds } from '#lib/server/public-concerts.ts';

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
