import { mayFor } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { mailsDue } from './audience.ts';
import { isPastConcert, getLibrary, orchestraOf, type Library } from './library.ts';
import { publicDetails, publishedIds, type PublicDetails } from './public-concerts.ts';
import { openSales } from './tickets.ts';

/**
 * What the website still lacks about the concerts ahead (#640): not published, no text, no word
 * about admission, no programme, no start time, no mail to those who asked for one, each with the way to the field that changes it.
 */

/** From six weeks before a concert its gaps count as open work; before that they only show. */
const URGENT_DAYS = 42;

export type WebsiteGap = keyof typeof t.concert.publish.gaps;

export interface ConcertGaps {
	id: string;
	title: string;
	/** "Montag, 1. März 2027". */
	date: string;
	day: string;
	published: boolean;
	/** Close enough to count as open work. */
	urgent: boolean;
	missing: { gap: WebsiteGap; href: string }[];
}

/** The gaps of the upcoming concerts this person plans, soonest first; complete ones are left out. */
export function gapsOf(library: Pick<Library, 'concerts' | 'today'>, published: ReadonlySet<string>, details: ReadonlyMap<string, PublicDetails>, sales: ReadonlySet<string>, mails: ReadonlySet<string> = new Set()): ConcertGaps[] {
	return library.concerts
		.flatMap((concert) => {
			const event = concert.event;
			if (!event || event.tentative || isPastConcert(concert, library.today)) return [];
			const page = `/kalender/${encodeURIComponent(concert.id)}`;
			/** The website part of the concert's page, open at this field. */
			const field = (name: string) => `${page}?planung&website=${name}#website`;
			const own = details.get(concert.id) ?? {};
			const on = published.has(concert.id);
			const missing: ConcertGaps['missing'] = [];
			const need = (gap: WebsiteGap, there: unknown, href: string) => void (there || missing.push({ gap, href }));
			need('publish', on, field('publish'));
			// The texts can only be entered once it is published.
			if (on) {
				need('text', own.text?.de, field('textDe'));
				need('textEn', own.text?.en, field('textEn'));
				need('admission', own.ticketNote?.de || own.ticketUrl || sales.has(concert.id), field('ticketNoteDe'));
			}
			need('programme', concert.program.length, `${page}/programm`);
			need('time', !event.allDay, `${page}?bearbeiten`);
			need('mail', !mails.has(concert.id), field('mail'));
			return missing.length
				? [{ id: concert.id, title: event.displayTitle, date: event.date.long, day: event.start.slice(0, 10), published: on, urgent: event.daysUntil <= URGENT_DAYS, missing }]
				: [];
		})
		.sort((a, b) => a.day.localeCompare(b.day));
}

/** The same for one person: only concerts whose programme they may edit; null when that is none of their work. */
export async function websiteGaps(locals: App.Locals, { urgent = false } = {}): Promise<ConcertGaps[] | null> {
	if (!locals.access.rights.has('programme.bearbeiten')) return null;
	const library = await getLibrary();
	const concerts = library.concerts.filter(
		({ event }) => event && !event.past && (!urgent || event.daysUntil <= URGENT_DAYS) && mayFor(locals.access, 'programme.bearbeiten', orchestraOf(library, event))
	);
	if (!concerts.length) return [];
	const [published, details, sales, mails] = await Promise.all([publishedIds(), publicDetails(), openSales(), mailsDue(concerts)]);
	return gapsOf({ concerts, today: library.today }, published, details, sales, new Set([...mails].filter((id) => published.has(id))));
}
