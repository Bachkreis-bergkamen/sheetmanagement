import { normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { minuteOfDay, packingList, stationsOf } from '#lib/events/concert-day.ts';
import type { DateInfo } from '#lib/events/date-info.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import type { Answer } from '#lib/signups/signups.ts';
import { myDuties } from './duties.ts';

const mapUrl = (location: string | undefined) => (location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}` : undefined);

/**
 * The start page on the day of a concert the member plays: the day's stations, their own jobs
 * among them, what to wear and what to pack. Null on every other day, for a concert without a
 * time, and for those who said they can't come.
 */
export async function concertDay(
	concert: ShownEvent | null,
	{ mine, answer, info, seen, email, now = new Date() }: { mine: boolean; answer: Answer | undefined; info: DateInfo | undefined; seen: ShownEvent[]; email: string | undefined; now?: Date }
) {
	if (!concert || concert.daysUntil !== 0 || concert.allDay || !mine || answer === 'no') return null;
	const day = eventDay(concert, config.timeZone);
	const rehearsals = seen
		.filter((event) => (event.type === 'probe' || event.type === 'generalprobe') && eventDay(event, config.timeZone) === day)
		.map((event) => ({ ...event, name: event.displayTitle, href: `/kalender/${encodeURIComponent(event.id)}` }));
	const jobs = email ? (await myDuties(normalizeEmail(email))).filter(({ slot }) => slot.eventId === concert.id) : [];
	const duties = jobs.map(({ slot }) => ({ task: slot.task, from: slot.from, to: slot.to, href: `/kalender/${encodeURIComponent(concert.id)}/dienste` }));
	return {
		stations: stationsOf(concert, { info, rehearsals, duties }, config.timeZone),
		/** The minute it was made in: the first picture is the server's, then the device counts on. */
		minute: minuteOfDay(now, config.timeZone),
		wear: info?.wear,
		note: info?.note,
		pack: packingList(info),
		mapUrl: mapUrl(concert.location)
	};
}
