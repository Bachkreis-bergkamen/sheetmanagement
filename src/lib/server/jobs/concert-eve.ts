import type { AccessList } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { dateInfoLines, type DateInfo } from '#lib/events/date-info.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';
import type { Reminder } from '#lib/reminders/reminders.ts';
import type { Signup } from '#lib/signups/signups.ts';
import { allDateInfo } from '../date-info.ts';
import type { Notice } from '../push/index.ts';

/**
 * The afternoon before a concert (#578): one message to everyone who said yes, with start, place
 * and "Gut zu wissen" (#570). Sent by the reminders job with the others, and before them, since
 * tomorrow's concert can't wait for the next run.
 */

/** Not before this hour, so the organisers have the morning to fill in the details. */
export const EVE_FROM = 15;
/** A push message holds about 4,000 bytes; the free text is the only part that can get long. */
const NOTE_MAX = 300;

const hourFormat = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: config.timeZone });

export async function concertEveReminders(
	events: ShownEvent[],
	signups: Map<string, Signup[]>,
	access: AccessList,
	/** The start as the other reminders write it: "Sonntag, 1. März, 17:00". */
	when: (event: ShownEvent) => string,
	now: number
): Promise<(Reminder<ShownEvent> & { notice: Notice })[]> {
	if (Number(hourFormat.format(now)) < EVE_FROM) return [];
	const concerts = events.filter((event) => event.type === 'konzert' && !event.past && !event.tentative && event.daysUntil === 1);
	if (!concerts.length) return [];

	const infos = await allDateInfo();
	// Someone who left since they answered isn't written to any more.
	const members = new Set(access.members.map((member) => member.email));
	return concerts.flatMap((event) => {
		const notice: Notice = {
			title: t.reminders.eveTitle(event.displayTitle),
			body: eveBody(when(event), event.location, infos.get(event.id)),
			url: `/kalender/${encodeURIComponent(event.id)}`,
			tag: `eve-${event.id}`
		};
		return (signups.get(event.id) ?? [])
			.filter((signup) => signup.answer === 'yes' && members.has(signup.email))
			.map((signup) => ({ kind: 'concert-eve' as const, subject: event.id, recipient: signup.email, about: event, notice }));
	});
}

/** One line per fact; the meeting time comes first, since a lock screen shows only the start. */
export function eveBody(when: string, place: string | undefined, info: DateInfo | undefined): string {
	const facts = info ? dateInfoLines({ ...info, note: shorten(info.note) }) : [];
	const lines = facts.map(({ label, text }) => `${label}: ${text}`);
	const start = [when, place].filter(Boolean).join(' · ');
	return facts[0]?.key === 'arrive' ? [lines[0], start, ...lines.slice(1)].join('\n') : [start, ...lines].join('\n');
}

const shorten = (note = '') => (note.length > NOTE_MAX ? `${note.slice(0, NOTE_MAX).trimEnd()} …` : note);
