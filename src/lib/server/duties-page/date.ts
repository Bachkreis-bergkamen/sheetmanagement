import { error, fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import { formatDay } from '#lib/events/format.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import { dutyStore } from '#lib/server/duties.ts';
import { getLibrary } from '#lib/server/library.ts';
import { today } from '#lib/server/members.ts';
import * as t from '#lib/i18n/texts.ts';

/** The store and the date: from the calendar, or as the jobs remember it once it left the calendar. */
export async function dateOf(id: string) {
	const store = await dutyStore();
	if (!store) error(404, t.duties.notSetUp);
	const library = await getLibrary();
	const event = library.schedule.ok ? library.schedule.byId.get(id) : undefined;
	if (event) {
		const day = eventDay(event, config.timeZone);
		return { store, event: { id: event.id, title: event.displayTitle, day, dateText: event.date.long, past: event.past, inCalendar: true } };
	}
	const slots = await store.slotsOf(id);
	if (!slots.length) error(library.schedule.ok ? 404 : 503, library.schedule.ok ? t.messages.noEvent : t.messages.calendarUnavailable);
	const { eventDay: day, eventTitle: title } = slots[0];
	return { store, event: { id, title, day, dateText: formatDay(day, config.locale), past: day < today(), inCalendar: false } };
}

/** The store, the date and the job named in the form, or why not. */
export async function jobIn(id: string, data: FormData) {
	const { store, event } = await dateOf(id);
	const slot = await store.slot(String(data.get('slot') ?? ''));
	return { store, event, slot: slot?.eventId === event.id ? slot : null };
}

/** What a form answers when saving fails. */
export const failed = (what: string, cause: unknown) => {
	console.error(`${what} failed:`, cause);
	return fail(503, { message: t.duties.failed });
};
