import type { ShownEvent } from '#lib/events/schedule.ts';
import { normalize } from '#lib/repertoire/sheet.ts';

/**
 * Dates that move, change place or are called off (#594). The reminders job keeps what it last
 * knew of every coming date and compares it with the calendar on each run. Plain functions: they
 * take that memory and give back the new one, with the changes to tell people about.
 *
 * A wrong "called off" is worse than none, so when in doubt nothing is said: see each rule below.
 */

/** What people know of a date: when it starts and where it is. */
export interface DateFacts {
	title: string;
	type: string;
	start: string;
	allDay: boolean;
	place?: string;
}

interface KnownDate extends DateFacts {
	/** When the job first saw it, in ms; 0 for those that were there from the start. */
	seen: number;
	/** What it seems to have become, and since when: told only once a later run finds the same. */
	maybe?: { what: string; since: number };
}

export interface DateChange {
	kind: 'moved' | 'place' | 'off';
	/** The date people answered to. */
	eventId: string;
	/** Where it is now, when it was deleted and entered again; else the same id. */
	nowId?: string;
	from: DateFacts;
	to?: DateFacts;
	/** When it was noticed, in ms. */
	at: number;
}

export interface KnownDates {
	/** The last run, in ms. */
	at: number;
	dates: Record<string, KnownDate>;
	/** Still being sent: a run only sends a few messages. */
	changes: DateChange[];
}

/** A change counts once it has looked the same for this long: the next run, half an hour later. */
const SETTLED_MS = 20 * 60_000;
/** For this long the changes found are still sent to whoever wasn't reached. */
const TELL_MS = 24 * 3600_000;
/** After a longer break the memory says nothing about what changed lately: start afresh. */
const STALE_MS = 48 * 3600_000;
/** More dates than this gone at once is trouble with the calendar, or someone tidying up. */
const MAX_GONE = 3;
/** A date entered again counts as the same one within these days of the old one. */
const REPLACED_DAYS = 14;
const DAY_MS = 86_400_000;

const CALLED_OFF = /\b(abgesagt|entfällt|fällt aus|ausgefallen|cancelled|canceled|called off)(?!\p{L})/iu;

type Event = Pick<ShownEvent, 'id' | 'type' | 'displayTitle' | 'title' | 'start' | 'allDay' | 'location' | 'past' | 'tentative'>;

const factsOf = (event: Event): DateFacts => ({ title: event.displayTitle, type: event.type, start: event.start, allDay: event.allDay, ...(event.location ? { place: event.location } : {}) });

/** The venue decides: an added street or postcode isn't another place. */
const venue = (place: string | undefined) => normalize((place ?? '').split(',')[0]);
const sameStart = (a: DateFacts, b: DateFacts) => a.allDay === b.allDay && Date.parse(a.start) === Date.parse(b.start);

/** Between a date with a time and one for the whole day only the day can differ, and the time zone blurs that. */
function moved(before: DateFacts, now: DateFacts) {
	if (before.allDay === now.allDay) return !sameStart(before, now);
	return Math.abs(Date.parse(before.start) - Date.parse(now.start)) >= DAY_MS;
}

function changeOf(before: DateFacts, now: DateFacts): 'moved' | 'place' | null {
	if (moved(before, now)) return 'moved';
	// A place filled in for the first time, or taken out, isn't a new place.
	return before.place && now.place && venue(before.place) !== venue(now.place) ? 'place' : null;
}

/** The same date entered again: same title and kind, new in the calendar, and close by. */
function replacement(gone: KnownDate, events: Event[], known: Record<string, KnownDate>, now: number) {
	const distance = (event: Event) => Math.abs(Date.parse(event.start) - Date.parse(gone.start));
	return events
		.filter((event) => {
			const seen = known[event.id]?.seen ?? now;
			return !event.past && event.type === gone.type && normalize(event.displayTitle) === normalize(gone.title) && now - seen < DAY_MS && distance(event) <= REPLACED_DAYS * DAY_MS;
		})
		.sort((a, b) => distance(a) - distance(b))[0];
}

/** Compares the calendar with what was known; on the first run nothing has changed. */
export function compareDates(before: KnownDates | null, events: Event[], now: number): KnownDates {
	const fresh = !before || now - before.at > STALE_MS;
	const known = fresh ? {} : before.dates;
	const next: KnownDates = { at: now, dates: {}, changes: fresh ? [] : before.changes.filter((change) => now - change.at < TELL_MS) };

	/** Whether the same was seen on an earlier run; otherwise it is kept in mind for the next one. */
	const settled = (date: KnownDate, what: string) => date.maybe?.what === what && now - date.maybe.since >= SETTLED_MS;
	const remember = (id: string, { maybe, ...date }: KnownDate, what: string) => {
		next.dates[id] = { ...date, maybe: maybe?.what === what ? maybe : { what, since: now } };
	};

	const present = new Map(events.map((event) => [event.id, event]));
	for (const event of events) {
		if (event.past) continue;
		const facts = factsOf(event);
		const date = known[event.id];
		if (!date) {
			next.dates[event.id] = { ...facts, seen: fresh ? 0 : now };
			continue;
		}
		const off = CALLED_OFF.test(event.title) && !CALLED_OFF.test(date.title);
		// An unconfirmed "(?)" date may still change its mind: people keep what they knew until it's settled.
		const kind = off ? ('off' as const) : event.tentative ? null : changeOf(date, facts);
		if (!kind) {
			const { maybe: _, ...same } = date;
			next.dates[event.id] = event.tentative ? same : { ...facts, seen: date.seen };
			continue;
		}
		const what = `${kind}|${facts.start}|${venue(facts.place)}`;
		if (!settled(date, what)) {
			remember(event.id, date, what);
			continue;
		}
		next.dates[event.id] = { ...facts, seen: date.seen };
		next.changes = next.changes.filter((change) => change.eventId !== event.id);
		next.changes.push({ kind, eventId: event.id, from: plain(date), ...(kind === 'off' ? {} : { to: facts }), at: now });
	}

	const gone = Object.entries(known).filter(([id, date]) => !present.has(id) && Date.parse(date.start) > now);
	if (gone.length > MAX_GONE) return next;
	for (const [id, date] of gone) {
		const again = replacement(date, events, known, now);
		const facts = again && factsOf(again);
		const what = again ? `again|${again.id}|${again.start}` : 'gone';
		if (!settled(date, what)) {
			remember(id, date, what);
			continue;
		}
		// Already announced by its title: deleting it afterwards is no news.
		if (CALLED_OFF.test(date.title)) continue;
		const kind = facts ? changeOf(date, facts) : 'off';
		next.changes = next.changes.filter((change) => change.eventId !== id);
		if (kind) next.changes.push({ kind, eventId: id, from: plain(date), ...(facts && again ? { to: facts, nowId: again.id } : {}), at: now });
	}
	return next;
}

function plain({ title, type, start, allDay, place }: KnownDate): DateFacts {
	return { title, type, start, allDay, ...(place ? { place } : {}) };
}

/** One message per person and change: moved a second time, it is another one. */
export const changeSubject = (change: DateChange) => `${change.eventId}@${change.kind === 'off' ? 'off' : `${change.to?.start}|${venue(change.to?.place)}`}`;
