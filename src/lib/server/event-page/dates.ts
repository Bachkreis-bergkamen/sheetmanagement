import { error, fail } from '@sveltejs/kit';
import { mayFor } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { getLibrary } from '#lib/server/library.ts';
import { sameOrchestra } from '#lib/repertoire/orchestras.ts';
import { splitList } from '#lib/repertoire/lists.ts';
import { changeableTypes, eventFormValues, newEventFromForm, orchestraTitle, ORCHESTRA_PROPERTY, TYPE_PROPERTY } from '#lib/events/new-event.ts';
import { calendarWriteEnabled } from '#lib/server/services.ts';
import { calendarRange, changeCalendarEvent, setEventOrchestras, type AddEventResult } from '#lib/server/schedule.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import { requireRight } from '#lib/server/auth/index.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';
import { plainText } from '#lib/events/plain-text.ts';

/** What to tell whoever saved when the calendar didn't take it. */
export const writeError = (result: Extract<AddEventResult, { ok: false }>) =>
	result.reason === 'rejected' ? t.calendar.add.errors.rejected(result.detail) : t.calendar.add.errors[result.reason];

/** The last day the site shows from the calendar: a date beyond would never show. */
function shownLast() {
	return eventDay({ start: calendarRange(Date.now()).to.toISOString(), allDay: false }, config.timeZone);
}

/** Concerts a rehearsal may be moved to: the upcoming ones, and the one it belongs to now. */
function editConcerts(events: ShownEvent[], event: ShownEvent) {
	if (event.type === 'konzert') return [];
	return events.filter((other) => other.type === 'konzert' && (!other.past || other.id === event.concertId));
}

/** Whose rehearsal it is, changed here by those who plan dates (several orchestras only). */
export function orchestraChoice(event: ShownEvent, orchestra: string | undefined, locals: App.Locals) {
	return event.type !== 'konzert' && config.orchestras.length > 1
		? {
				current: orchestra ? config.orchestras.filter((name) => splitList(orchestra).some((other) => sameOrchestra(name, other))) : config.orchestras,
				all: config.orchestras,
				canChange: locals.access.rights.has('termine.planen') && calendarWriteEnabled()
			}
		: null;
}

/** The event as its form shows it. */
const formValues = (event: ShownEvent) =>
	eventFormValues({ ...event, description: plainText(event.description) }, { timeZone: config.timeZone, orchestras: config.orchestras });

/** Those who plan dates change it here: title, type, time, place, note; it's changed in the Google Calendar. */
export function dateForm(event: ShownEvent, events: ShownEvent[], orchestra: string | undefined, locals: App.Locals) {
	return locals.access.rights.has('termine.planen')
		? {
				writable: calendarWriteEnabled(),
				last: shownLast(),
				types: changeableTypes(event, config.events),
				orchestras: config.orchestras,
				concerts: editConcerts(events, event).map((concert) => ({
					id: concert.id,
					title: concert.displayTitle,
					date: concert.date.long
				})),
				values: {
					...formValues(event),
					orchestra: orchestra ?? ''
				}
			}
		: null;
}

/**
 * Changes a date in the Google Calendar ("termine.planen", CALENDAR_WRITE): the
 * same form as adding one on /kalender, filled in. Also for dates already past.
 */
export async function saveDate(id: string, request: Request, locals: App.Locals) {
	requireRight(locals, 'termine.planen');
	const form = await request.formData();
	const values = Object.fromEntries([...form].map(([name, value]) => [name, String(value)]));
	values.orchestra = form.getAll('orchestra').map(String).join(', ');
	// Also not moved to another orchestra by a role limited to some (#305).
	const own = locals.access.scopes?.get('termine.planen');
	if (own && !mayFor(locals.access, 'termine.planen', values.orchestra)) {
		return fail(403, { eventError: t.calendar.add.otherOrchestra(own.join(', ')), eventValues: values });
	}
	if (!calendarWriteEnabled()) return fail(503, { eventError: t.calendar.add.readOnly, eventValues: values });
	const library = await getLibrary();
	const schedule = library.schedule;
	const event = schedule.ok ? schedule.byId.get(id) : undefined;
	if (!schedule.ok || !event) error(404, t.messages.noEvent);
	if (!changeableTypes(event, config.events).some((type) => type === values.type)) return fail(400, { eventError: t.calendar.add.problems.type, eventValues: values });
	const concerts = editConcerts(schedule.events, event);
	const before = formValues(event);
	const sameTimes = (['date', 'start', 'end'] as const).every((name) => (values[name] ?? '') === before[name]);
	const parsed = newEventFromForm(form, {
		keywords: config.events,
		timeZone: config.timeZone,
		concerts,
		orchestras: config.orchestras,
		range: { first: '', last: shownLast() },
		editing: { concertId: event.concertId, sameTimes }
	});
	if ('error' in parsed) return fail(400, { eventError: t.calendar.add.problems[parsed.error], eventValues: values });
	const { extendedProperties, location, description, start, end, summary } = parsed.event;
	// The note as the calendar keeps it (it may be HTML) stays unless it was changed here.
	const note = description ?? '';
	// All of the orchestras, or a concert: nothing kept on the event. Nor a type its title says.
	// Only what the event has is removed: Google may turn down the whole change otherwise.
	const shared: Record<string, string | null> = { ...extendedProperties?.shared };
	if (event.orchestras) shared[ORCHESTRA_PROPERTY] ??= null;
	if (event.keptType) shared[TYPE_PROPERTY] ??= null;
	const result = await changeCalendarEvent(event.id, {
		summary,
		...(sameTimes ? {} : { start, end }),
		location: location ?? '',
		...(note !== (plainText(event.description) ?? '') ? { description: note } : {}),
		...(Object.keys(shared).length ? { extendedProperties: { shared } } : {})
	});
	if (!result.ok) return fail(result.reason === 'failed' ? 503 : 400, { eventError: writeError(result), eventValues: values });
	return { eventSaved: true };
}

/** Which orchestras a rehearsal is for, ticked one by one; also for rehearsals already past. */
export async function saveOrchestras(id: string, request: Request, locals: App.Locals) {
	requireRight(locals, 'termine.planen');
	const library = await getLibrary();
	const event = library.schedule.ok ? library.schedule.byId.get(id) : undefined;
	if (!event || event.type === 'konzert') error(404, t.messages.noEvent);
	const ticked = new Set((await request.formData()).getAll('orchestra').map(String));
	const chosen = config.orchestras.filter((name) => ticked.has(name));
	if (!chosen.length) return fail(400, { orchestraError: t.concert.orchestras.none });
	const own = locals.access.scopes?.get('termine.planen');
	if (own && !mayFor(locals.access, 'termine.planen', chosen.join(', '))) return fail(403, { orchestraError: t.calendar.add.otherOrchestra(own.join(', ')) });
	const result = await setEventOrchestras(event.id, {
		summary: orchestraTitle(event.title, chosen, config.orchestras),
		orchestras: chosen.join(', ')
	});
	if (!result.ok) return fail(result.reason === 'failed' ? 503 : 400, { orchestraError: writeError(result) });
	return { orchestrasSaved: true };
}
