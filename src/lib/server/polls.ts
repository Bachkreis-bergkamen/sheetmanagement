import { normalizeEmail, type Member } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { asks, canSeePoll, mayPropose, OPEN_PROPOSALS, ownSections, sectionalFromForm } from '#lib/polls/audience.ts';
import { datesFromForm, daysOf, isOpen, type Poll, type Sectional } from '#lib/polls/polls.ts';
import { DEMO_ADMIN } from './demo/data.ts';
import { today } from './members.ts';
import { featureStore } from './feature-store.ts';
import { MemoryPollStore, SqlPollStore, type PollStore } from './polls-store.ts';
import { getAccessList } from './repertoire.ts';
import { daysBefore } from '#lib/days.ts';

/**
 * Date polls (#95) live in D1, the binding "DB" in cloudflare.config.ts (#161); without it the feature
 * says it isn't set up. The demo keeps them in memory, with a sample poll.
 */

const current = featureStore((db) => new SqlPollStore(db), demoPolls);

export function pollStore(): PollStore | null {
	return current();
}

export interface PollViewer {
	email: string;
	name: string;
	member?: Member;
	/** Whether a poll waits for this person's answer. */
	asked: (poll: Poll) => boolean;
	/** Creates and closes polls, and sees them all ("termine.planen"). */
	plans: boolean;
}

export async function pollViewer(locals: App.Locals): Promise<PollViewer | null> {
	const user = locals.access.user;
	// Members only: a signed-in stranger with no groups isn't ruled out by canSeePoll (GHSA-j5xv-r2gr-2rpm).
	if (!user || !locals.access.member) return null;
	const member = (await getAccessList().catch(() => null))?.membersByEmail.get(normalizeEmail(user.email));
	const day = today();
	return {
		email: normalizeEmail(user.email),
		name: member?.name ?? user.name,
		member,
		asked: (poll) => asks(poll, member, day, config),
		plans: locals.access.rights.has('termine.planen')
	};
}

/** The polls someone may see, newest first; none when the store or the person is missing. */
export async function visiblePolls(locals: App.Locals): Promise<Poll[]> {
	const store = pollStore();
	const viewer = await pollViewer(locals);
	if (!store || !viewer) return [];
	return (await store.list()).filter((poll) => canSeePoll(poll, viewer, viewer.asked(poll)));
}

/** Open polls meant for you that you haven't answered yet: "Wartet auf dich" on the start page. */
export async function unansweredPolls(locals: App.Locals, today: string): Promise<Poll[]> {
	const store = pollStore();
	const viewer = await pollViewer(locals);
	if (!store || !viewer) return [];
	return (await store.unanswered(viewer.email)).filter((poll) => isOpen(poll, today) && viewer.asked(poll));
}

/** The members a sectional is for, by the same rule that decides who sees and answers it. */
const sectionMembers = (members: Member[], sectional: Sectional, day: string) => members.filter((member) => asks({ groups: [], sectional }, member, day, config));

/**
 * What a member may propose a sectional for (#622): their own sections and orchestras, each with
 * how many others would be asked. Null for whoever doesn't play now; no sections without an instrument.
 */
export async function proposalChoices(locals: App.Locals) {
	const viewer = await pollViewer(locals);
	if (!viewer?.member || !mayPropose(viewer.member, today())) return null;
	const { member } = viewer;
	const members = (await getAccessList().catch(() => null))?.members ?? [];
	const orchestras = member.orchestras.length ? member.orchestras : config.orchestras;
	const sections = ownSections(member, config);
	return {
		sections,
		orchestras,
		others: sections.flatMap((section) =>
			(orchestras.length ? orchestras : ['']).map((orchestra) => ({
				section,
				orchestra,
				count: sectionMembers(members, { section, orchestra }, today()).filter((other) => other.email !== member.email).length
			}))
		)
	};
}

/** A member's proposal for a sectional, as a date poll for that section alone. Nobody gets a message: it waits in the app. */
export async function proposeSectional(locals: App.Locals, data: FormData): Promise<{ id: string } | { status: number; error: string }> {
	const store = pollStore();
	const viewer = await pollViewer(locals);
	const choices = await proposalChoices(locals);
	if (!store) return { status: 503, error: t.polls.notSetUp };
	if (!viewer || !choices) return { status: 403, error: t.messages.noRight };
	const sectional = sectionalFromForm(data, choices.sections, choices.orchestras);
	if (!sectional) return { status: 400, error: t.sectionals.errors.section };
	if (!choices.others.some(({ section, orchestra, count }) => section === sectional.section && orchestra === sectional.orchestra && count)) return { status: 400, error: t.sectionals.errors.alone };
	const dates = datesFromForm(data);
	if ('error' in dates) return { status: 400, error: t.polls.errors[dates.error] };
	const day = today();
	if (dates.options.some((option) => option.date < day)) return { status: 400, error: t.sectionals.errors.past };
	try {
		const open = (await store.list()).filter((poll) => poll.sectional && poll.createdBy === viewer.email && isOpen(poll, day) && lastDay(poll) >= day);
		if (open.length >= OPEN_PROPOSALS) return { status: 409, error: t.sectionals.errors.tooMany(OPEN_PROPOSALS) };
		return await store.create({ title: t.sectionals.pollTitle(sectional.section), groups: [], sectional, ...dates }, viewer);
	} catch (cause) {
		console.error('Proposing a sectional failed:', cause);
		return { status: 503, error: t.polls.failed };
	}
}

const lastDay = (poll: Poll) => poll.options.flatMap(daysOf).sort().at(-1) ?? '';

/** Sectionals agreed on, for the calendar of those who play in them (and whoever proposed them): with the chosen dates only. */
export const agreedSectionals = (polls: Poll[], viewer: PollViewer) =>
	polls
		.filter((poll) => poll.sectional && poll.closedAt && poll.chosen.length && concerns(poll, viewer))
		.map((poll) => ({ ...poll, options: poll.options.filter((option) => poll.chosen.includes(option.id)), fixed: true }));

/** Planners may open every section's proposals, but those of others don't belong in their own calendar. */
export const concerns = (poll: Poll, viewer: PollViewer) => !poll.sectional || viewer.asked(poll) || poll.createdBy === viewer.email;

/** How long a sectional stays after its last date. */
const KEEP_SECTIONALS_DAYS = 30;

/** Sectionals long over go, with their answers; once a day. Organisers' polls stay until they delete them. */
export async function pruneSectionals(): Promise<void> {
	const store = pollStore();
	if (!store) return;
	const before = daysBefore(today(), KEEP_SECTIONALS_DAYS);
	for (const poll of await store.list()) if (poll.sectional && lastDay(poll) < before) await store.remove(poll.id);
}

const DAY_MS = 86_400_000;
const day = (offset: number) => new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);
/** The Saturday in about `weeks` weeks. */
const saturday = (weeks: number) => {
	const date = new Date(Date.now() + weeks * 7 * DAY_MS);
	return day(weeks * 7 + ((6 - date.getUTCDay() + 7) % 7));
};

/** The day after that Saturday. */
const sunday = (weeks: number) => new Date(Date.parse(saturday(weeks)) + DAY_MS).toISOString().slice(0, 10);

/** A rehearsal weekend the orga team is still deciding on, with a few answers in. */
function demoPolls(): MemoryPollStore {
	const store = new MemoryPollStore();
	const created = new Date(Date.now() - 2 * DAY_MS).toISOString();
	void store
		.create(
			{
				title: 'Probenwochenende',
				note: 'Samstag und Sonntag in der Aula; wir brauchen den Termin bis Ende des Monats für die Raumbuchung.',
				// Each choice a whole weekend, Saturday and Sunday.
				options: [6, 7, 8, 9].map((weeks, i) => ({ id: `o${i + 1}`, date: saturday(weeks), until: sunday(weeks), start: '10:00', end: '17:00' })),
				groups: ['Orga', 'Dirigat', 'Vorstand'],
				deadline: day(9)
			},
			DEMO_ADMIN,
			created
		)
		.then(async ({ id }) => {
			await store.respond(id, {
				email: 'david@example.org',
				name: 'David Dirigent',
				choices: { o1: 'no', o2: 'yes', o3: 'yes', o4: 'maybe' },
				updatedAt: created
			});
			await store.respond(id, {
				email: 'tim@example.org',
				name: 'Tim Trompeter',
				choices: { o1: 'maybe', o2: 'yes', o3: 'no', o4: 'yes' },
				comment: 'Am 3. Termin bin ich auf einer Hochzeit.',
				updatedAt: created
			});
		});
	return store;
}

/** A poll with how many answered it, and whether this person did or is asked to. */
export async function pollLine(store: PollStore, poll: Poll, viewer: PollViewer) {
	const responses = (await store.get(poll.id))?.responses ?? [];
	return { ...poll, answers: responses.length, answered: responses.some((response) => response.email === viewer.email), asked: viewer.asked(poll) };
}
