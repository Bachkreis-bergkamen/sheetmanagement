import { error, fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import { changedAnswers } from '#lib/signups/answer-many.ts';
import { feedbackUser } from '#lib/server/feedback.ts';
import { askedDates, getLibrary } from '#lib/server/library.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { SheetLayoutError } from '#lib/server/sheet-writes.ts';
import { myAnswers, saveSignups } from '#lib/server/signups.ts';

/** /kalender/antworten (#569): the dates ahead that ask the member, with their answers, and saving several at once. */

async function upcoming(locals: App.Locals): Promise<ShownEvent[] | null> {
	const library = await getLibrary();
	if (!library.schedule.ok) return null;
	const asked = await askedDates(library, locals);
	return library.schedule.events.filter((event) => !event.past && asked(event));
}

/** The last day of a date. An all-day one ends at the midnight after it, as Google has it. */
function lastDay(event: ShownEvent, first: string) {
	const end = new Date(Date.parse(event.end) - 1);
	const day = eventDay({ start: event.allDay ? end.toISOString().slice(0, 10) : end.toISOString(), allDay: event.allDay }, config.timeZone);
	return day > first ? day : first;
}

export async function datesToAnswer(locals: App.Locals) {
	if (!feedbackUser(locals)) error(403, t.signups.signInNeeded);
	const [events, answers] = await Promise.all([upcoming(locals), myAnswers(locals)]);
	if (!events) error(503, t.messages.calendarUnavailable);
	if (!answers) error(503, t.signups.notSetUp);
	return {
		dates: events.map((event) => {
			const from = eventDay(event, config.timeZone);
			return {
				id: event.id,
				title: event.displayTitle,
				type: event.type,
				tentative: event.tentative,
				date: event.date,
				place: event.location?.split(',')[0].trim(),
				from,
				to: lastDay(event, from),
				answer: answers[event.id] ?? null
			};
		})
	};
}

export async function answerDates(request: Request, locals: App.Locals) {
	const user = feedbackUser(locals);
	if (!user) return fail(403, { message: t.signups.signInNeeded });
	const data = await request.formData();
	const events = new Map((await upcoming(locals))?.map((event) => [event.id, event]));
	const changed = changedAnswers(data, events.keys());
	if (!changed.length) return { saved: 0 };
	try {
		await saveSignups(
			changed.map(({ id, answer }) => ({ event: { id, label: `${events.get(id)!.displayTitle} · ${events.get(id)!.date.long}` }, answer })),
			user
		);
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { message: t.signups.notSetUp });
		const { status, message } = notSaved('Saving several sign-ups', cause, t.signups.failed);
		return fail(status, { message });
	}
	return { saved: changed.length };
}
