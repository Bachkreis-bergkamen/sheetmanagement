import type { AccessList } from '#lib/access/access.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';
import { changeSubject, compareDates, type DateChange, type DateFacts, type KnownDates } from '#lib/reminders/date-changes.ts';
import type { Reminder } from '#lib/reminders/reminders.ts';
import type { Signup } from '#lib/signups/signups.ts';
import type { Store } from '../db/types.ts';
import type { Notice } from '../push/index.ts';

/**
 * Tells those who said yes or maybe when a date moves, changes place or is called off (#594).
 * What counts as a change is worked out in reminders/date-changes.ts; here it is kept between
 * the runs, as one entry in job_state without anything about people, and turned into messages.
 */

const KEY = 'dates:known:v1';

type Told = Reminder<DateChange> & { notice: Notice; answers?: { eventId: string; until: number } };

async function known(store: Store): Promise<KnownDates | null> {
	const text = await store.getState(KEY);
	try {
		return text ? (JSON.parse(text) as KnownDates) : null;
	} catch {
		return null;
	}
}

export async function dateChangeReminders(
	store: Store,
	events: ShownEvent[],
	signups: Map<string, Signup[]>,
	access: AccessList,
	/** The start as the other reminders write it: "Sonntag, 1. März, 17:00". */
	when: (event: Pick<DateFacts, 'start' | 'allDay'>) => string,
	now: number
): Promise<Told[]> {
	const next = compareDates(await known(store), events, now);
	await store.setState(KEY, JSON.stringify(next));

	// Someone who left since they answered isn't written to any more.
	const members = new Set(access.members.map((member) => member.email));
	return next.changes.flatMap((change) => {
		const { from, to } = change;
		// Over by now, whether it moved or not.
		if (Date.parse((to ?? from).start) < now) return [];
		const id = change.nowId ?? change.eventId;
		const listed = events.some((event) => event.id === id);
		const notice: Notice = {
			title: t.reminders.changed[change.kind](from.title),
			body: to ? t.reminders.changedBody(place(when(to), to), change.kind === 'place' ? (from.place ?? '') : when(from), !!change.nowId) : t.reminders.offBody(place(when(from), from)),
			url: listed ? `/kalender/${encodeURIComponent(id)}` : '/kalender',
			tag: `changed-${change.eventId}`
		};
		return (signups.get(change.eventId) ?? [])
			.filter((signup) => signup.answer !== 'no' && members.has(signup.email))
			.map((signup) => ({
				kind: 'date-change' as const,
				subject: changeSubject(change),
				recipient: signup.email,
				about: change,
				notice,
				...(to ? { answers: { eventId: id, until: Date.parse(to.start) + 86_400_000 } } : {})
			}));
	});
}

const place = (start: string, facts: DateFacts) => [start, facts.place].filter(Boolean).join(' · ');
