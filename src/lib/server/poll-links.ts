import { isAdminOnly, type Member } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { asks } from '#lib/polls/audience.ts';
import { calendarLink, choicesFromForm, isOpen, type Poll } from '#lib/polls/polls.ts';
import { authConfig } from './auth/index.ts';
import { pollToken, readPollToken } from './auth/mail-links.ts';
import { today } from './members.ts';
import { pollStore } from './polls.ts';
import { getAccessList } from './repertoire.ts';

/**
 * Answering a date poll without signing in: whoever runs a poll sends each person it's for a
 * link of their own (/antwort/umfrage/<token>), signed for that person and that poll. The answer
 * is kept under the same address as one from the app, so both ways change the same answer.
 */

/** The members a poll is for: in one of its groups or its section, and not only an admin or parent account. */
export async function pollPeople(poll: Poll): Promise<Member[]> {
	return ((await getAccessList())?.members ?? []).filter((member) => isAsked(poll, member));
}

const isAsked = (poll: Poll, member: Member) =>
	member.status !== 'inaktiv' && !isAdminOnly(member) && asks(poll, member, today(), config);

/** Each person's link, for the one who runs the poll to send; none while links can't be signed. */
export async function personalLinks(poll: Poll, people: Member[], answered: Set<string>, origin: string) {
	const auth = authConfig();
	if (auth.mode === 'off' || !auth.sessionSecret) return [];
	return Promise.all(
		people.map(async ({ email, name }) => ({
			name,
			answered: answered.has(email),
			url: `${origin}/antwort/umfrage/${await pollToken(email, poll.id, auth.sessionSecret)}`
		}))
	);
}

/** The poll and person a link is for; null once the poll is gone or no longer asks them. */
async function openLink(token: string) {
	const auth = authConfig();
	const store = pollStore();
	if (auth.mode === 'off' || !auth.sessionSecret || !store) return null;
	const link = await readPollToken(token, auth.sessionSecret);
	if (!link) return null;
	const [found, access] = await Promise.all([store.get(link.pollId), getAccessList()]);
	const member = access?.membersByEmail.get(link.email);
	if (!found || !member || !isAsked(found.poll, member)) return null;
	return { store, member, ...found };
}

/** What the link's page shows: the poll and this person's own answer, nobody else's. */
export async function pollByLink(token: string) {
	const found = await openLink(token);
	if (!found) return null;
	const { poll, member, responses } = found;
	const mine = responses.find((response) => response.email === member.email);
	return {
		id: poll.id,
		title: poll.title,
		note: poll.note,
		place: poll.sectional?.place,
		by: poll.createdByName,
		deadline: poll.deadline,
		options: poll.options,
		// The dates decided on, each with a link into the person's own calendar.
		chosen: poll.options.filter((option) => poll.chosen.includes(option.id)).map((option) => ({ option, calendarUrl: calendarLink(poll.title, option, config.timeZone, poll.note, poll.sectional?.place) })),
		open: isOpen(poll, today()),
		firstName: member.name.split(/\s+/)[0],
		answered: !!mine,
		choices: mine?.choices ?? {},
		comment: mine?.comment ?? ''
	};
}

/** Saves the answer sent from a link's page. */
export async function answerByLink(token: string, data: FormData): Promise<'saved' | 'invalid' | 'closed' | 'failed'> {
	const found = await openLink(token);
	if (!found) return 'invalid';
	const { store, poll, member } = found;
	if (!isOpen(poll, today())) return 'closed';
	try {
		await store.respond(poll.id, { email: member.email, name: member.name, ...choicesFromForm(poll, data), updatedAt: new Date().toISOString() });
		return 'saved';
	} catch (cause) {
		console.error('Saving a poll answer from a link failed:', cause);
		return 'failed';
	}
}
