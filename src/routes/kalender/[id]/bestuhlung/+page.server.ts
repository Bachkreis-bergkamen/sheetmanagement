import { error, fail } from '@sveltejs/kit';
import { countingMembers, isAdminOnly, mayFor } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { readInstrumentation } from '#lib/music/instrumentation.ts';
import { commonInstruments, formatInstrument, parseInstruments, playableInstruments } from '#lib/music/my-parts.ts';
import { readState, writeState } from '#lib/server/app-state.ts';
import { getLibrary, orchestraOf } from '#lib/server/library.ts';
import { getAccessList, getMusicConfig, getSignups } from '#lib/server/repertoire.ts';
import { applyChange, mergeBesetzung, readEdits, type SeatedPerson, type SeatingChange } from '#lib/signups/seating.ts';
import { sectionOf } from '#lib/signups/signups.ts';
import { standIns } from '#lib/signups/step-in.ts';
import type { Actions, PageServerLoad } from './$types';

/** What the planners changed by hand, per date: kept in the app's store, not in the sheet. */
const keyOf = (id: string) => `bestuhlung:${id}`;
/** Who plays on stage: no score, no reductions. */
const onStage = () => playableInstruments(config).filter((name) => config.instruments.find((instrument) => instrument.name === name)?.family !== 'partitur');
const instruments = () => new Set(onStage());
const readEditsOf = (id: string) => readState(keyOf(id), (value) => readEdits(value, instruments()));

/**
 * A concert's Bestuhlungsplan: who said yes (or maybe), in the section they play at this date,
 * from the sign-ups tab, so answers given in the app and rows typed into the sheet count alike.
 * Next to it what the programme's Besetzung needs, to show the chairs nobody has taken, and what
 * the planners changed by hand: names put down, chairs kept free. For an empty chair, who could
 * step in (#616), from the orchestras the viewer's role covers; ?stimme=Oboe opens it for a part.
 */
export const load: PageServerLoad = async ({ params, locals, url }) => {
	const library = await getLibrary();
	const schedule = library.schedule;
	const event = schedule.ok ? schedule.byId.get(params.id) : undefined;
	if (!event) {
		if (!schedule.ok) error(503, t.messages.calendarUnavailable);
		error(404, t.messages.noEvent);
	}
	const head = { id: event.id, title: event.displayTitle, date: event.date.long };
	const [signups, access, music, edits] = await Promise.all([getSignups(), getAccessList(), getMusicConfig(), readEditsOf(event.id)]);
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
		else people.push({ name, instrument: choice.instrument, ...(choice.numbers[0] ? { number: choice.numbers[0] } : {}), answer: signup.answer });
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
	const [asked] = parseInstruments(url.searchParams.get('stimme') ?? '', music);
	const stepIn = event.past
		? null
		: {
				people: standIns(members, answers, {
					orchestra: orchestraOf(library, event),
					today: library.today,
					music,
					maySee: (member) => mayFor(locals.access, 'anmeldungen.sehen', member.orchestras.join(', '))
				}),
				asked: asked ? { instrument: asked.instrument, part: formatInstrument(asked) } : null,
				concert: {
					title: event.displayTitle,
					when: [event.date.long, event.date.time].filter(Boolean).join(', '),
					place: event.location,
					program: [...new Set((concert?.program ?? []).map((item) => item.title))],
					url: `/kalender/${encodeURIComponent(event.id)}`
				}
			};
	return { ...head, state: 'ready' as const, people, needed, noInstrument, open, edits, instruments: picks(), stepIn };
};

/** The usual instruments first, then the rest, for the form that puts someone down by hand. */
const picks = () => {
	const all = onStage();
	const common = new Set(commonInstruments(config));
	return { common: all.filter((name) => common.has(name)), more: all.filter((name) => !common.has(name)) };
};

/** One change from the form, checked; null if it doesn't fit. */
function changeFrom(kind: SeatingChange['kind'], data: FormData): SeatingChange | null {
	const text = (key: string) => String(data.get(key) ?? '').trim();
	const id = text('id');
	const newId = () => crypto.randomUUID().slice(0, 8);
	switch (kind) {
		case 'addPerson': {
			const instrument = text('instrument');
			const number = Number(text('number'));
			if (!text('name') || !instruments().has(instrument)) return null;
			return { kind, id: newId(), name: text('name'), instrument, ...(Number.isInteger(number) && number > 0 && number < 10 ? { number } : {}) };
		}
		case 'addFree': {
			const section = text('section');
			const at = Number(text('at'));
			if (!instruments().has(section.split(':')[0])) return null;
			return { kind, id: newId(), section, at: Number.isInteger(at) && at >= 0 ? at : 0 };
		}
		case 'moveFree':
			return id ? { kind, id, by: Number(text('by')) || 0 } : null;
		case 'removePerson':
		case 'removeFree':
			return id ? { kind, id } : null;
	}
}

/** Reads what's kept, makes the one change and keeps the result: a change made meanwhile by someone else stays. */
const change =
	(kind: SeatingChange['kind']): Actions[string] =>
	async ({ params, request }) => {
		const library = await getLibrary();
		const event = library.schedule.ok ? library.schedule.byId.get(params.id) : undefined;
		if (!event) return fail(404, { message: t.messages.noEvent });
		const wanted = changeFrom(kind, await request.formData());
		if (!wanted) return fail(400, { message: t.bestuhlung.invalid });
		try {
			const next = applyChange(await readEditsOf(event.id), wanted);
			if (next) await writeState(keyOf(event.id), next);
		} catch {
			return fail(503, { message: t.bestuhlung.failed });
		}
		return { saved: true };
	};

export const actions: Actions = {
	addPerson: change('addPerson'),
	removePerson: change('removePerson'),
	addFree: change('addFree'),
	removeFree: change('removeFree'),
	moveFree: change('moveFree')
};
