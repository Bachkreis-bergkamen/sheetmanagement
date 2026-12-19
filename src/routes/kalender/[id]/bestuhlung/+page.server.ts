import { error } from '@sveltejs/kit';
import { countingMembers, isAdminOnly } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { readInstrumentation } from '#lib/music/instrumentation.ts';
import { getLibrary, orchestraOf } from '#lib/server/library.ts';
import { getAccessList, getMusicConfig, getSignups } from '#lib/server/repertoire.ts';
import { mergeBesetzung, type SeatedPerson } from '#lib/signups/seating.ts';
import { sectionOf } from '#lib/signups/signups.ts';
import type { PageServerLoad } from './$types';

/**
 * A concert's Bestuhlungsplan: who said yes (or maybe), in the section they play at this date,
 * from the sign-ups tab, so answers given in the app and rows typed into the sheet count alike.
 * Next to it what the programme's Besetzung needs, to show the chairs nobody has taken.
 */
export const load: PageServerLoad = async ({ params }) => {
	const library = await getLibrary();
	const schedule = library.schedule;
	const event = schedule.ok ? schedule.byId.get(params.id) : undefined;
	if (!event) {
		if (!schedule.ok) error(503, t.messages.calendarUnavailable);
		error(404, t.messages.noEvent);
	}
	const head = {
		id: event.id,
		title: event.displayTitle,
		date: event.date.long
	};
	const [signups, access, music] = await Promise.all([getSignups(), getAccessList(), getMusicConfig()]);
	if (!signups) return { ...head, state: 'not-set-up' as const };

	const answers = signups.byEvent.get(event.id) ?? [];
	const members = access?.members ?? [];
	const byEmail = new Map(members.map((member) => [member.email, member]));
	const people: SeatedPerson[] = [];
	const noInstrument: string[] = [];
	for (const signup of answers) {
		if (signup.answer === 'no') continue;
		const member = byEmail.get(signup.email);
		// The shared admin account doesn't play, even if it clicked an answer.
		if (isAdminOnly(member)) continue;
		const name = member?.name ?? signup.name;
		const choice = sectionOf(signup.instrument, member, music);
		if (!choice) noInstrument.push(name);
		else
			people.push({
				name,
				instrument: choice.instrument,
				...(choice.numbers[0] ? { number: choice.numbers[0] } : {}),
				answer: signup.answer
			});
	}
	const answered = new Set(answers.map((signup) => signup.email));
	const open = countingMembers(members, orchestraOf(library, event), library.today).filter((member) => member.instrument && !answered.has(member.email)).length;
	// The Besetzung of every piece on the programme, as one.
	const concert = library.concertsById.get(event.id);
	const needed = mergeBesetzung(
		(concert?.program ?? []).map((item) => {
			const piece = item.pieceId ? library.piecesById.get(item.pieceId) : undefined;
			return readInstrumentation(piece?.sheet?.instrumentation, music);
		})
	);
	return {
		...head,
		state: 'ready' as const,
		people,
		needed,
		noInstrument,
		open
	};
};
