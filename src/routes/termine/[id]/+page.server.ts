import { error, fail, redirect } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { canSeePoll } from '#lib/polls/audience.ts';
import { bestOption, calendarLink, choicesFromForm, isOpen, scoreOptions, type Poll } from '#lib/polls/polls.ts';
import { today } from '#lib/server/members.ts';
import { personalLinks, pollPeople } from '#lib/server/poll-links.ts';
import { pollStore, pollViewer, type PollViewer } from '#lib/server/polls.ts';
import type { Actions, PageServerLoad } from './$types';

/** The poll and who's looking, or the reason they can't. */
async function open(locals: App.Locals, id: string) {
	const store = pollStore();
	const viewer = await pollViewer(locals);
	if (!viewer) error(401, t.messages.signInFirst);
	if (!store) error(404, t.polls.notSetUp);
	const found = await store.get(id);
	// Not found and not meant for you look the same: a poll's title says nothing to others.
	if (!found || !canSeePoll(found.poll, viewer, viewer.asked(found.poll))) error(404, t.polls.noAccess);
	return { store, viewer, ...found };
}

const mayManage = (poll: Poll, viewer: PollViewer) => viewer.plans || poll.createdBy === viewer.email;

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { viewer, poll, responses } = await open(locals, params.id);
	const scores = scoreOptions(poll, responses);
	const best = bestOption(poll, responses);
	const chosen = poll.options.filter((option) => poll.chosen.includes(option.id));
	// Who the poll is for but hasn't answered yet: worth a nudge in the group chat.
	const people = await pollPeople(poll).catch(() => []);
	const answered = new Set(responses.map((response) => response.email));
	const waiting = people.filter((member) => !answered.has(member.email)).map((member) => member.name);
	const manage = mayManage(poll, viewer);
	return {
		poll,
		responses,
		mine: responses.find((response) => response.email === viewer.email) ?? null,
		scores: scores.map(({ option, yes, maybe, no }) => ({ id: option.id, yes, maybe, no })),
		best: best?.id,
		open: isOpen(poll, today()),
		manage,
		waiting,
		// Whoever has a person's link answers in their name: only for those who run the poll, and
		// for a sectional (#622) only for organisers, not for the member who proposed it.
		links: manage && (!poll.sectional || viewer.plans) ? await personalLinks(poll, people, answered, url.origin) : [],
		// Nobody was sent a message about a sectional, so whoever proposed it passes it on.
		share: poll.sectional && poll.createdBy === viewer.email && isOpen(poll, today()) ? `${url.origin}/termine/${poll.id}` : null,
		saved: url.searchParams.has('gespeichert'),
		// One calendar entry per chosen date: a weekend is two events.
		calendarUrls: Object.fromEntries(chosen.map((option) => [option.id, calendarLink(poll.title, option, config.timeZone, poll.note, poll.sectional?.place)]))
	};
};

export const actions: Actions = {
	answer: async ({ locals, params, request }) => {
		const { store, viewer, poll } = await open(locals, params.id);
		if (!isOpen(poll, today())) return fail(409, { error: t.polls.closed });
		const { choices, comment } = choicesFromForm(poll, await request.formData());
		try {
			await store.respond(poll.id, { email: viewer.email, name: viewer.name, choices, comment, updatedAt: new Date().toISOString() });
		} catch (cause) {
			console.error('Saving a poll answer failed:', cause);
			return fail(503, { error: t.polls.failed });
		}
		redirect(303, `/termine/${poll.id}?gespeichert`);
	},

	close: async ({ locals, params, request }) => {
		const { store, viewer, poll } = await open(locals, params.id);
		if (!mayManage(poll, viewer)) error(403, t.messages.noRight);
		// Ticked dates, in the poll's order; none closes it without a date.
		const ticked = new Set((await request.formData()).getAll('option').map(String));
		await store.close(
			poll.id,
			poll.options.filter((option) => ticked.has(option.id)).map((option) => option.id)
		);
		return { closed: true };
	},

	reopen: async ({ locals, params }) => {
		const { store, viewer, poll } = await open(locals, params.id);
		if (!mayManage(poll, viewer)) error(403, t.messages.noRight);
		await store.reopen(poll.id);
		return { reopened: true };
	},

	remove: async ({ locals, params }) => {
		const { store, viewer, poll } = await open(locals, params.id);
		if (!mayManage(poll, viewer)) error(403, t.messages.noRight);
		await store.remove(poll.id);
		redirect(303, '/termine');
	}
};
