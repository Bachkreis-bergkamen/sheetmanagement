import { fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import { dateInfoLines } from '#lib/events/date-info.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';
import { standInParts } from '#lib/music/instrumentation.ts';
import { formatInstrument, matchParts, playedParts, type InstrumentChoice } from '#lib/music/my-parts.ts';
import { pickedAt } from '#lib/music/part-assignments.ts';
import type { Part } from '#lib/music/types.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import type { ManualPerson, SeatingEdits } from '#lib/signups/seating.ts';
import { readState, recordIn, writeState } from './app-state.ts';
import { authConfig, requireRight } from './auth/index.ts';
import { readStandInToken, standInToken } from './auth/mail-links.ts';
import { randomToken } from './auth/session.ts';
import { allDateInfo } from './date-info.ts';
import { getLibrary, namedItem, type Library } from './library.ts';
import { today } from './members.ts';
import { notSaved } from './not-saved.ts';
import { forOrchestra } from '#lib/music/flex-tables.ts';
import { getMusicConfig, getPartAssignments, getRehearsalPlan } from './repertoire.ts';
import { getSchedule } from './schedule.ts';
import { changeEdits, editsOf } from './seating-edits.ts';

/**
 * Someone who helps out at one concert (#620): a planner puts them on its Bestuhlungsplan by hand
 * and sends them a link of their own (/aushilfe/<token>). Without an account it shows this
 * concert, its rehearsals, the programme and only their own parts. It works up to the concert's
 * last day; the day after, the person is taken off the plan, so nothing about them is kept.
 */

const PDF = 'application/pdf';
/** The concerts with such links, by id, with their last day: what the daily job goes through. */
const INDEX = 'aushilfen';
const readIndex = () => readState(INDEX, recordIn<string>);

/** The day a link ends with: a concert over several days counts until its last. */
function lastDay(event: Pick<ShownEvent, 'start' | 'end' | 'allDay'>): string {
	const first = eventDay(event, config.timeZone);
	if (!event.end) return first;
	// The end is not part of it any more: midnight, or for whole days the day after.
	const end = new Date(new Date(event.end).getTime() - 1);
	const last = event.allDay ? end.toISOString().slice(0, 10) : eventDay({ start: end.toISOString(), allDay: false }, config.timeZone);
	return last > first ? last : first;
}

const mayLink = (locals: App.Locals) => locals.auth === 'on' && locals.access.rights.has('programme.bearbeiten');

/** For the plan's page: who was put down by hand, each with their link if they have one; null for those who may not give any. */
export async function standInLinks(locals: App.Locals, event: ShownEvent, edits: SeatingEdits, origin: string) {
	const auth = authConfig();
	if (!mayLink(locals) || auth.mode === 'off' || !auth.sessionSecret || lastDay(event) < today()) return null;
	return Promise.all(
		edits.people.map(async ({ id, name, instrument, number, link }) => ({
			id,
			name,
			part: formatInstrument({ instrument, numbers: number ? [number] : [] }),
			url: link ? `${origin}/aushilfe/${await standInToken(event.id, id, link, auth.sessionSecret)}` : null
		}))
	);
}

async function setLink(eventId: string, request: Request, locals: App.Locals, link: string) {
	requireRight(locals, 'programme.bearbeiten');
	const schedule = await getSchedule();
	const event = schedule.ok ? schedule.byId.get(eventId) : undefined;
	if (!event || lastDay(event) < today()) return fail(404, { message: t.messages.noEvent });
	const id = String((await request.formData()).get('id') ?? '');
	try {
		// First the list the daily job reads: a link must never outlive the job's knowing of it.
		if (link) await writeState(INDEX, { ...(await readIndex()), [event.id]: lastDay(event) });
		if (!(await changeEdits(event.id, { kind: 'setLink', id, link }))) return fail(404, { message: t.standIns.gone });
	} catch (cause) {
		const { status, message } = notSaved("Saving a stand-in's link", cause, t.bestuhlung.failed);
		return fail(status, { message });
	}
	return { linked: link ? id : undefined };
}

/** A new link for someone on the plan; an earlier one of theirs stops working. */
export const createStandInLink = (eventId: string, request: Request, locals: App.Locals) => setLink(eventId, request, locals, randomToken(12));
export const blockStandInLink = (eventId: string, request: Request, locals: App.Locals) => setLink(eventId, request, locals, '');

/** The concert and person a link is for; null once it ended, was blocked, or the person is off the plan. */
async function openLink(token: string): Promise<{ library: Library; event: ShownEvent; person: ManualPerson } | null> {
	const auth = authConfig();
	if (auth.mode === 'off' || !auth.sessionSecret) return null;
	const link = await readStandInToken(token, auth.sessionSecret);
	if (!link) return null;
	const [library, edits] = await Promise.all([getLibrary(), editsOf(link.eventId)]);
	const event = library.schedule.ok ? library.schedule.byId.get(link.eventId) : undefined;
	const person = edits.people.find(({ id }) => id === link.personId);
	if (!event || !person || person.link !== link.key || lastDay(event) < today()) return null;
	return { library, event, person };
}

/** The programme with this person's parts: PDFs only, the ones someone with their instrument plays from. */
async function programOf(library: Library, event: ShownEvent, person: ManualPerson) {
	const [music, assignments] = await Promise.all([getMusicConfig(), getPartAssignments()]);
	const concert = library.concertsById.get(event.id);
	const played: InstrumentChoice[] = [{ instrument: person.instrument, numbers: person.number ? [person.number] : [] }];
	return (concert?.program ?? []).map((item) => {
		const piece = item.pieceId ? library.piecesById.get(item.pieceId) : undefined;
		const parts = piece?.detail ? playedParts(piece.detail, item.movements, item.sections) : [];
		// What the conductor assigned to the instrument for this piece (#262) holds for them too.
		const { choices } = pickedAt(
			{ email: undefined, choices: played },
			assignments.assignments,
			{ piece: piece?.sheet?.title ?? item.title, concerts: concert?.sheet ? [concert.sheet.title, concert.sheet.ref] : [] },
			config
		);
		const table = forOrchestra(music, item.orchestra ?? concert?.orchestra);
		const mine = new Map<string, Part>();
		for (const choice of choices) {
			const { own, shared } = matchParts(parts, choice, table);
			const found = own.length || shared.length ? [...own, ...shared] : standInParts(parts, choice, table, piece?.sheet?.instrumentation);
			for (const part of found) if (part.mimeType === PDF) mine.set(part.id, part);
		}
		return {
			title: item.title,
			subtitle: item.subtitle ?? item.composer,
			orchestra: (concert?.orchestras.length ?? 0) > 1 ? item.orchestra : undefined,
			parts: [...mine.values()].map(({ id, label }) => ({ id, label }))
		};
	});
}

const mapUrl = (location: string | undefined) => (location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}` : undefined);

/** What the link's page shows. */
export async function standInView(token: string) {
	const found = await openLink(token);
	if (!found) return null;
	const { library, event, person } = found;
	const [infos, plan, program] = await Promise.all([allDateInfo(), getRehearsalPlan(), programOf(library, event, person)]);
	const shown = (date: ShownEvent) => ({
		id: date.id,
		title: date.displayTitle,
		when: [date.date.long, date.date.time].filter(Boolean).join(', '),
		location: date.location,
		mapUrl: mapUrl(date.location),
		info: dateInfoLines(infos.get(date.id) ?? {}),
		pieces: (plan?.byEvent.get(date.id) ?? []).map((entry) => namedItem(library, entry.pieceName).title)
	});
	const rehearsals = event.rehearsalIds.map((id) => (library.schedule.ok ? library.schedule.byId.get(id) : undefined)).filter((date) => !!date && !date.past) as ShownEvent[];
	return {
		firstName: person.name.split(/\s+/)[0],
		part: formatInstrument({ instrument: person.instrument, numbers: person.number ? [person.number] : [] }),
		concert: shown(event),
		rehearsals: rehearsals.map(shown),
		program
	};
}

/** Whether this file is one of the person's own parts: nothing else opens with their link. */
export async function standInHasPart(token: string, id: string): Promise<boolean> {
	const found = await openLink(token);
	return !!found && (await programOf(found.library, found.event, found.person)).some((item) => item.parts.some((part) => part.id === id));
}

/** Takes everyone who had a link off the plans of concerts that are over; from the daily retention job. */
export async function pruneStandIns(): Promise<void> {
	const [index, schedule] = await Promise.all([readIndex(), getSchedule()]);
	const left: Record<string, string> = {};
	for (const [eventId, kept] of Object.entries(index)) {
		// A concert that was moved counts with its day of today.
		const event = schedule.ok ? schedule.byId.get(eventId) : undefined;
		if ((event ? lastDay(event) : kept) >= today()) {
			left[eventId] = event ? lastDay(event) : kept;
			continue;
		}
		for (const person of (await editsOf(eventId)).people) if (person.link !== undefined) await changeEdits(eventId, { kind: 'removePerson', id: person.id });
	}
	if (JSON.stringify(left) !== JSON.stringify(index)) await writeState(INDEX, left);
}
