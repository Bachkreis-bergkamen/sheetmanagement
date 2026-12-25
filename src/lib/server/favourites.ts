import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import { greetingText, resultsOf, resultsOut, votingFor, votingOpen, wallClock, type Greeting, type Result, type Voting } from '#lib/favourites/favourites.ts';
import * as t from '#lib/i18n/texts.ts';
import { daysBefore } from '#lib/page-counts.ts';
import { requireRight } from './auth/index.ts';
import type { D1 } from './db/sql.ts';
import { getStore } from './db/index.ts';
import { isDemo } from './env.ts';
import { MemoryFavouriteStore, SqlFavouriteStore, type FavouriteStore } from './favourites-store.ts';
import { getLibrary, type LibraryConcert } from './library.ts';
import { today } from './members.ts';
import { notSaved } from './not-saved.ts';
import { perDatabase } from './polls-store.ts';
import { publishedIds } from './public-concerts.ts';

/**
 * The audience's favourite piece (#668, see #lib/favourites/favourites.ts): the website sends the
 * votes and greetings of its programme page, members see the result on the concert's page.
 */

const EDITOR = 'programme.bearbeiten';
/** A whole hall may share one address (its Wi-Fi, a mobile network), so this only stops a program. */
const PER_VISITOR_HOUR = 150;
const PER_HOUR = 1500;
/** Greetings nobody let through go after this many days. */
const KEEP_DAYS = 60;

let demo: Promise<MemoryFavouriteStore> | null = null;
const sql = perDatabase((db) => new SqlFavouriteStore(db));

export async function favouriteStore(): Promise<FavouriteStore | null> {
	if (isDemo()) return (demo ??= demoFavourites());
	const db = (env as { DB?: D1 }).DB;
	return db ? sql(db) : null;
}

export function resetDemoFavourites() {
	demo = null;
}

const DEMO_CONCERT = 'demo-sommerkonzert';

/** The demo's last concert with a programme: a clear favourite, one greeting for all to read and one that waits. */
async function demoFavourites() {
	const store = new MemoryFavouriteStore();
	const titles = titlesOf((await getLibrary()).concertsById.get(DEMO_CONCERT));
	for (const [index, votes] of [19, 34, 12, 8].entries()) for (let i = 0; i < votes && titles[index]; i++) await store.vote(DEMO_CONCERT, titles[index]);
	const at = new Date(Date.now() - 58 * 86_400_000).toISOString();
	await store.greet({ id: 'demo-gruss-1', concertId: DEMO_CONCERT, text: 'Was für ein schöner Abend! Bitte nächstes Jahr wieder.', at });
	await store.greet({ id: 'demo-gruss-2', concertId: DEMO_CONCERT, text: 'Unsere Enkelin will jetzt Geige lernen. Danke!', at });
	await store.show(DEMO_CONCERT, 'demo-gruss-1');
	return store;
}

const titlesOf = (concert: LibraryConcert | undefined) => concert?.program.map((item) => item.title) ?? [];
const now = () => wallClock(new Date(), config.timeZone);

/** When the website asks about this concert, for its feed; undefined once it's over. */
export function votingInFeed(concert: LibraryConcert | undefined): Voting | undefined {
	const voting = votingFor(concert?.event, titlesOf(concert), config.timeZone);
	return voting && now().slice(0, 10) <= voting.until ? voting : undefined;
}

export type VoteProblem = 'closed' | 'piece' | 'greeting' | 'rate' | 'unavailable';
export type VoteResult = { ok: true } | { ok: false; status: number; problem: VoteProblem };
const refused = (status: number, problem: VoteProblem): VoteResult => ({ ok: false, status, problem });

/** One vote from the website: `concert` (its id), `piece` (the title as in the programme), `greeting` if they like. */
export async function castVote(body: Record<string, unknown>, visitor: string): Promise<VoteResult> {
	const id = typeof body.concert === 'string' ? body.concert : '';
	const [library, published] = await Promise.all([getLibrary(), publishedIds()]);
	const concert = published.has(id) ? library.concertsById.get(id) : undefined;
	const titles = titlesOf(concert);
	const voting = votingFor(concert?.event, titles, config.timeZone);
	if (!voting || !votingOpen(voting, now())) return refused(409, 'closed');
	const title = titles.find((each) => each === body.piece);
	if (!title) return refused(400, 'piece');
	const text = greetingText(body.greeting);
	if (text === 'long') return refused(400, 'greeting');
	const counters = getStore();
	if ((await counters.hit(`favourite:ip:${visitor}`, 60)) > PER_VISITOR_HOUR || (await counters.hit('favourite:all', 60)) > PER_HOUR) return refused(429, 'rate');
	const store = await favouriteStore();
	if (!store) return refused(503, 'unavailable');
	await store.vote(id, title);
	if (text) await store.greet({ id: crypto.randomUUID(), concertId: id, text, at: new Date().toISOString() });
	return { ok: true };
}

export interface ShownFavourites {
	results: Result[];
	votes: number;
	greetings: Pick<Greeting, 'id' | 'text' | 'shown'>[];
	/** Whether this person lets greetings through. */
	edits: boolean;
}

/** For the concert's page, from the day after; null while there's nothing to show. */
export async function eventFavourites(concert: LibraryConcert | undefined, locals: App.Locals): Promise<ShownFavourites | null> {
	if (!concert) return null;
	const voting = votingFor(concert.event, titlesOf(concert), config.timeZone);
	if (voting && !resultsOut(voting, now())) return null;
	try {
		const store = await favouriteStore();
		if (!store) return null;
		const [counts, greetings] = await Promise.all([store.votes(concert.id), store.greetings(concert.id)]);
		const results = resultsOf(titlesOf(concert), counts);
		const votes = results.reduce((sum, result) => sum + result.votes, 0);
		const edits = locals.access.rights.has(EDITOR);
		const readable = greetings.filter((greeting) => greeting.shown || edits).map(({ id, text, shown }) => ({ id, text, shown }));
		return votes || readable.length ? { results, votes, greetings: readable, edits } : null;
	} catch (cause) {
		console.error('Reading the audience’s favourite failed:', cause);
		return null;
	}
}

/** The two buttons beside a greeting: let it through, or delete it. */
export async function changeGreeting(concertId: string, request: Request, locals: App.Locals) {
	requireRight(locals, EDITOR);
	const data = await request.formData();
	const id = String(data.get('id') ?? '');
	try {
		const store = await favouriteStore();
		if (data.has('zeigen')) await store?.show(concertId, id);
		else await store?.removeGreeting(concertId, id);
		return { greetingSaved: true };
	} catch (cause) {
		const { status, message } = notSaved('Changing a greeting', cause, t.favourites.failed);
		return fail(status, { greetingError: message });
	}
}

/** For "Zu erledigen": greetings to read, by concert; none when they can't be read. */
export async function waitingGreetings(locals: App.Locals): Promise<{ id: string; title: string; count: number }[]> {
	if (!locals.access.rights.has(EDITOR)) return [];
	try {
		const waiting = await (await favouriteStore())?.waiting();
		if (!waiting?.size) return [];
		const { concertsById } = await getLibrary();
		return [...waiting].flatMap(([id, count]) => {
			const concert = concertsById.get(id);
			// Before the results are out, the concert's page shows none of them.
			const voting = votingFor(concert?.event, titlesOf(concert), config.timeZone);
			return concert && (!voting || resultsOut(voting, now())) ? [{ id, title: concert.title, count }] : [];
		});
	} catch (cause) {
		console.error('Counting the greetings failed:', cause);
		return [];
	}
}

export const pruneGreetings = async (): Promise<void> => (await favouriteStore())?.prune(daysBefore(today(), KEEP_DAYS));
