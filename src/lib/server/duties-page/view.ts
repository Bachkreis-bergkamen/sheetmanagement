import { config } from '#lib/config/index.ts';
import { eventPlaces, jobTime, placesOf, sortSlots } from '#lib/duties/duties.ts';
import { dateFormat } from '#lib/events/format.ts';
import { DUTY_RIGHT, dutyPerson, helpers } from '#lib/server/duties.ts';
import { getAccessList } from '#lib/server/repertoire.ts';
import * as t from '#lib/i18n/texts.ts';
import { dateOf } from './date.ts';

const nudgeDate = dateFormat(config.locale, { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: config.timeZone });

/** What the date needs, who took which place, and its lifts. */
export async function dutiesView(locals: App.Locals, id: string) {
	const { store, event } = await dateOf(id);
	const list = await getAccessList().catch(() => null);
	const me = await dutyPerson(locals, list);
	const manage = locals.access.rights.has(DUTY_RIGHT);
	const [slots, takes, templates, rides, nudges] = await Promise.all([
		store.slotsOf(event.id),
		store.takesOf(event.id),
		manage ? store.templates() : [],
		store.ridesOf(event.id),
		manage ? store.nudges() : []
	]);
	// The calendar is the truth for the title and day; the jobs keep a copy for when it's gone.
	if (event.inCalendar && [...slots, ...rides].some((one) => one.eventTitle !== event.title || one.eventDay !== event.day)) {
		await store.renameEvent(event.id, event.day, event.title).catch((cause) => console.error('Renaming the Dienste of a date failed:', cause));
	}
	const busy = new Set(takes.map((take) => take.email));
	const nudged = nudges.find((one) => one.eventId === event.id);
	return {
		event: { id: event.id, title: event.title, dateText: event.dateText, past: event.past },
		// A parent account (#299) can't open the date's page; back to their area.
		back: locals.access.parent?.only ? '/eltern' : `/kalender/${encodeURIComponent(event.id)}`,
		slots: sortSlots(slots).map((slot) => {
			const { on, free } = placesOf(slot, takes);
			return {
				id: slot.id,
				task: slot.task,
				from: slot.from ?? '',
				to: slot.to ?? '',
				time: jobTime(slot, t.duties.startsAt),
				needed: slot.needed,
				note: slot.note ?? '',
				free,
				on: on.map((take) => ({ email: take.email, name: take.name, me: take.email === me?.email, offered: !!take.offered })),
				mine: !!me && on.some((take) => take.email === me.email)
			};
		}),
		places: eventPlaces(slots, takes),
		canTake: !!me && !event.past,
		manage,
		people: manage ? helpers(list, { parents: true }) : [],
		templates: templates.map((template) => ({ id: template.id, name: template.name, count: template.jobs.length })),
		// Members without a job here, for the reminder; parents aren't asked unprompted.
		nudge:
			manage && slots.length && !event.past && eventPlaces(slots, takes).free
				? { waiting: helpers(list).filter((person) => !busy.has(person.email)).length, last: nudged ? nudgeDate.format(new Date(nudged.requestedAt)) : undefined }
				: null,
		me: me?.email ?? '',
		rides: rides.map((ride) => ({ id: ride.id, kind: ride.kind, name: ride.name, from: ride.from, seats: ride.seats, note: ride.note ?? '', mine: ride.email === me?.email }))
	};
}
