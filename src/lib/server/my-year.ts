import { error } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import { lookBackYear, myYear, pickYear, wasThere, yearsOf } from '#lib/repertoire/my-year.ts';
import type { Answer } from '#lib/signups/signups.ts';
import { chronicleConcert, getChronicle } from './chronicle.ts';
import { getStore } from './db/index.ts';
import { isOn, orchestra } from './env.ts';
import { feedbackUser } from './feedback.ts';
import { shownDates, type Library } from './library.ts';
import { today } from './members.ts';
import { programFor } from './my-concerts.ts';
import { getAccessList, getAttendance } from './repertoire.ts';
import { myAnswers } from './signups.ts';

/** /rueckblick (#592): the signed-in member's own year. Read for them alone, and nothing is stored. */

/** The member's own practice days, if they have it turned on. */
async function practiceDays(email: string) {
	const store = getStore();
	try {
		return (await store.practiceOn(email)) ? await store.practiceOf(email) : [];
	} catch (cause) {
		console.error('Loading practice time for the look back failed:', cause);
		return [];
	}
}

async function attendanceIfOn() {
	if (!isOn('attendance')) return null;
	return getAttendance().catch((cause) => {
		console.error('Loading the attendance for the look back failed:', cause);
		return null;
	});
}

export async function myYearView(locals: App.Locals, asked: string | null) {
	const user = feedbackUser(locals);
	if (!user) error(403, t.myYear.signInNeeded);
	const list = await getAccessList();
	const member = list?.membersByEmail.get(normalizeEmail(user.email));
	const email = member?.email ?? normalizeEmail(user.email);
	const [{ library, past }, answers, attendance, practice] = await Promise.all([getChronicle(), myAnswers(locals), attendanceIfOn(), practiceDays(email)]);
	if (!library.schedule.ok) error(503, t.messages.calendarUnavailable);

	const shown = await shownDates(library, locals);
	const attended = library.schedule.events.filter((event) => {
		const ticks = attendance?.byEvent.get(event.id);
		return event.past && shown(event) && wasThere(ticks?.get(email), !!ticks, answers?.[event.id] === 'yes');
	});
	const source = {
		played: attended
			.filter((event) => event.type === 'konzert')
			.flatMap((event) => {
				const concert = library.concertsById.get(event.id);
				return concert ? [chronicleConcert(library, { ...concert, program: programFor(concert, member) })] : [];
			}),
		all: past,
		rehearsals: attended.filter((event) => event.type === 'probe' || event.type === 'generalprobe').map((event) => eventDay(event, config.timeZone)),
		practice
	};
	const years = yearsOf(source);
	const year = pickYear(years, asked, today());
	const { cover, colours } = orchestra();
	// The colours are for the story and its picture, as on the posters.
	return { years, look: year === undefined ? null : myYear(year, source), cover, accentDark: colours.dark };
}

/** The year the start page offers to look back on, once the member said yes to a date in it. */
export function offeredYear(library: Pick<Library, 'schedule'>, answers: Record<string, Answer> | null): number | null {
	const year = lookBackYear(today());
	if (year === null || !answers || !library.schedule.ok) return null;
	const some = library.schedule.events.some((event) => event.past && answers[event.id] === 'yes' && eventDay(event, config.timeZone).startsWith(`${year}-`));
	return some ? year : null;
}
