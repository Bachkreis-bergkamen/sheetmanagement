import { fail } from '@sveltejs/kit';
import { normalizeEmail, playsIn, type Member } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { forestView, runUpStart } from '#lib/practice/forest.ts';
import { getStore } from './db/index.ts';
import { feedbackUser } from './feedback.ts';
import { getLibrary, isPastConcert, type Library } from './library.ts';
import { today } from './members.ts';
import { notSaved } from './not-saved.ts';
import { getAccessList } from './repertoire.ts';
import { eventDay } from '#lib/repertoire/dates.ts';

/**
 * /ueben/wald (#665): the practice trees of all who planted theirs. Read are only their hours, and
 * the page gets how far each tree has grown and the hours of all together, never a name.
 */

/** The next concert the member's orchestras play, with the day the run-up to it began. */
function nextConcert(library: Library, member: Member, day: string) {
	const theirs = library.concerts.filter((concert) => playsIn(member, concert.orchestra));
	const dayOf = (concert: (typeof theirs)[number]) => (concert.event ? eventDay(concert.event, config.timeZone) : concert.dateKey);
	// Newest first, as the library keeps them.
	const next = theirs.filter((concert) => !isPastConcert(concert, library.today) && /^\d{4}-\d{2}-\d{2}$/.test(dayOf(concert))).at(-1);
	if (!next) return null;
	const before = library.concerts.find((concert) => isPastConcert(concert, library.today) && playsIn({ orchestras: next.orchestras }, concert.orchestra));
	const previous = before && dayOf(before);
	const concertDay = dayOf(next);
	return { title: next.title, day: concertDay, orchestra: next.orchestra, start: runUpStart(concertDay, previous && /^\d{4}-\d{2}-\d{2}$/.test(previous) ? previous : undefined, day) };
}

export async function forestPage(locals: App.Locals) {
	const user = feedbackUser(locals);
	if (!user) return null;
	const email = normalizeEmail(user.email);
	const store = getStore();
	const [access, library, practising, planted] = await Promise.all([getAccessList(), getLibrary(), store.practiceOn(email), store.inForest(email)]);
	const member = access?.membersByEmail.get(email);
	if (!access || !member) return null;
	const concert = nextConcert(library, member, today());
	const trees = await store.forest(concert?.start ?? today());
	// Everyone who plays that concert, so all of them see the same forest and the same goal.
	const together = trees.filter((tree) => {
		const other = access.membersByEmail.get(tree.email);
		return !!other && (concert ? playsIn(other, concert.orchestra) : playsIn(other, member.orchestras.join(', ')));
	});
	return {
		practising,
		planted,
		concert: concert?.start ? { title: concert.title, day: concert.day } : null,
		forest: forestView(together, email, concert?.start ? { start: concert.start, day: concert.day } : null)
	};
}

/** "Meinen Baum pflanzen", or taking it out again without `an`. Planting turns practice time on, which the tree grows from. */
export async function plantTree(locals: App.Locals, request: Request) {
	const user = feedbackUser(locals);
	if (!user) return fail(403, { message: t.signups.signInNeeded });
	const email = normalizeEmail(user.email);
	const on = (await request.formData()).has('an');
	try {
		if (on) await getStore().setPracticeOn(email, true);
		await getStore().setInForest(email, on);
	} catch (cause) {
		const { status, message } = notSaved('Planting a tree in the forest', cause, t.forest.failed);
		return fail(status, { message });
	}
	return { planted: on };
}
