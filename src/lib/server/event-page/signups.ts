import { fail } from '@sveltejs/kit';
import { normalizeEmail, playsIn } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { formatInstrument, parseInstruments, playableInstruments, sectionsOf } from '#lib/music/my-parts.ts';
import { ANSWERS, coverage as signupCoverage, groupSections, totals, type Answer, type SectionCoverage } from '#lib/signups/signups.ts';
import { feedbackUser, formText } from '#lib/server/feedback.ts';
import { isOn } from '#lib/server/env.ts';
import { today } from '#lib/server/members.ts';
import { saveSignup, withdrawSignup } from '#lib/server/signups.ts';
import { getLibrary } from '#lib/server/library.ts';
import { getAccessList, getSignups } from '#lib/server/repertoire.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { SheetLayoutError } from '#lib/server/sheet-writes.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';

/**
 * Sign-ups for an upcoming calendar event: the member's own answer, and the coverage per
 * section. Everyone sees the counts; names and comments need "anmeldungen.sehen".
 */
export async function eventSignups(event: ShownEvent, orchestra: string | undefined, locals: App.Locals) {
	if (event.past || !isOn('signups')) return null;
	const user = feedbackUser(locals);
	if (!user) return locals.auth === 'on' ? { state: 'sign-in' as const } : null;
	const [list, access] = await Promise.all([getSignups(), getAccessList()]);
	if (!list) return { state: 'not-set-up' as const };
	const answers = list.byEvent.get(event.id) ?? [];
	const email = normalizeEmail(user.email);
	const mine = answers.find((signup) => signup.email === email);
	const member = access?.membersByEmail.get(email);
	const own = parseInstruments(member?.instrument ?? '', config);
	// The member's sections one by one ("Geige I", "Geige II", "Viola") to pick from.
	const ownSections = sectionsOf(own);
	const sections = signupCoverage(answers, access?.members ?? [], config, { orchestra, today: today() });
	const seeAll = locals.access.rights.has('anmeldungen.sehen');
	const shown = (list: SectionCoverage[]) =>
		list.map(({ label, yes, maybe, no, open }) => ({
			label,
			counts: { yes: yes.length, maybe: maybe.length, no: no.length, open: open.length },
			names: seeAll ? { yes, maybe, no, open } : null
		}));
	// Each instrument as one line, the violins by part; part by part for whoever wants it.
	const grouped = groupSections(sections, config.splitSections);
	return {
		state: 'ready' as const,
		mine: mine ? { answer: mine.answer, instrument: mine.instrument, comment: mine.comment } : null,
		// Another orchestra's date doesn't ask, but whoever helps out can still answer.
		notAskedFor: member && !playsIn(member, orchestra) ? orchestra : undefined,
		ownInstrument: own[0] ? formatInstrument({ instrument: own[0].instrument, numbers: own[0].numbers.slice(0, 1) }) : '',
		ownSections,
		instruments: playableInstruments(config),
		totals: totals(sections),
		seeAll,
		// The Bestuhlungsplan from these answers, for a concert and whoever may see the names.
		seatingUrl: seeAll && event.type === 'konzert' ? `/kalender/${encodeURIComponent(event.id)}/bestuhlung` : undefined,
		sections: shown(grouped),
		byPart: grouped.length < sections.length ? shown(sections) : null,
		comments: seeAll
			? answers.filter((signup) => signup.comment).map((signup) => ({ name: access?.membersByEmail.get(signup.email)?.name ?? signup.name, comment: signup.comment }))
			: []
	};
}

/** The upcoming calendar event a sign-up is for, with a readable label for the sheet. */
async function upcoming(id: string) {
	const library = await getLibrary();
	const event = library.schedule.ok ? library.schedule.byId.get(id) : undefined;
	return event && !event.past ? { id: event.id, label: `${event.displayTitle} · ${event.date.long}` } : null;
}

/** Runs one sign-up write; a missing tab or a failed write becomes a message. */
async function signupChange(locals: App.Locals, id: string, work: (event: { id: string; label: string }, user: NonNullable<ReturnType<typeof feedbackUser>>) => Promise<void>) {
	const user = feedbackUser(locals);
	if (!isOn('signups')) return fail(404, { signupError: t.signups.gone });
	if (!user) return fail(403, { signupError: t.signups.signInNeeded });
	const event = await upcoming(id);
	if (!event) return fail(404, { signupError: t.signups.gone });
	try {
		await work(event, user);
		return { signupSaved: true };
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { signupError: t.signups.notSetUp });
		const { status, message } = notSaved('Saving a sign-up', cause, t.signups.failed);
		return fail(status, { signupError: message });
	}
}

/** One click: Zusage, Vielleicht or Absage; instrument and comment stay as they were. */
export async function answerEvent(id: string, request: Request, locals: App.Locals) {
	const data = await request.formData();
	const answer = formText(data, 'answer') as Answer;
	if (!ANSWERS.includes(answer)) return fail(400, { signupError: t.signups.failed });
	const details = data.has('comment')
		? {
				instrument: parseInstruments(formText(data, 'instrument'), config).length ? formText(data, 'instrument') : '',
				comment: formText(data, 'comment', 500)
			}
		: {};
	return signupChange(locals, id, (event, user) => saveSignup(event, user, { answer, ...details }));
}

/** Takes the answer back. */
export const withdrawAnswer = (id: string, locals: App.Locals) => signupChange(locals, id, (event, user) => withdrawSignup(event.id, user));
