import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { currentStatus, normalizeEmail, type Member } from '#lib/access/access.ts';
import { PAIR_DAYS, pairEnds, type Pair, type Player } from '#lib/buddies/buddies.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { formatInstruments, parseInstruments } from '#lib/music/my-parts.ts';
import { daysBefore } from '#lib/page-counts.ts';
import { parentsOf } from '#lib/parents/photos.ts';
import { requireRight } from './auth/index.ts';
import { MemoryBuddyStore, SqlBuddyStore, type BuddyStore } from './buddies-store.ts';
import type { D1 } from './db/sql.ts';
import { DEMO_DESK_PARTNER, DEMO_MEMBER } from './demo/data.ts';
import { isDemo } from './env.ts';
import { feedbackUser } from './feedback.ts';
import { today } from './members.ts';
import { notSaved } from './not-saved.ts';
import { perDatabase } from './polls-store.ts';
import { notify } from './push/index.ts';
import { getAccessList } from './repertoire.ts';

/**
 * /patenschaften (#667): members offer to look after someone new, and those who manage the
 * members bring two together. The new one gets the buddy's name and address, as the offer says;
 * the buddy gets the new one's name and instrument only.
 */

const MANAGE = 'mitglieder.verwalten';

let demo: Promise<MemoryBuddyStore> | null = null;
const sql = perDatabase((db) => new SqlBuddyStore(db));

export async function buddyStore(): Promise<BuddyStore | null> {
	if (isDemo()) return (demo ??= demoBuddies());
	const db = (env as { DB?: D1 }).DB;
	return db ? sql(db) : null;
}

export function resetDemoBuddies() {
	demo = null;
}

/** The demo member's desk partner looks after them; two others offer to. */
async function demoBuddies() {
	const store = new MemoryBuddyStore();
	for (const email of [DEMO_DESK_PARTNER.email, 'paul@example.org', 'lea@example.org']) await store.setOffer(email, true);
	await store.pair({ newcomer: DEMO_MEMBER.email, buddy: DEMO_DESK_PARTNER.email, since: new Date(Date.now() - 6 * 86_400_000).toISOString() });
	return store;
}

const plays = (member: Member | undefined): member is Member => !!member && currentStatus(member, today()) === 'aktiv';

/** Those still running: one past its day is over even if the job hasn't run yet. */
async function running(store: BuddyStore): Promise<Pair[]> {
	const from = daysBefore(today(), PAIR_DAYS);
	return (await store.pairs()).filter((pair) => pair.since >= from);
}

const instruments = (member: Member) => formatInstruments(parseInstruments(member.instrument ?? '', config));

/** A member's own side: the buddy who looks after them, and whom they look after. */
function sides(email: string, pairs: Pair[], members: Map<string, Member>) {
	const buddy = members.get(pairs.find((pair) => pair.newcomer === email)?.buddy ?? '');
	return {
		buddy: plays(buddy) ? { name: buddy.name, email: buddy.email, instrument: instruments(buddy) } : null,
		newcomers: pairs
			.filter((pair) => pair.buddy === email)
			.flatMap((pair) => {
				const member = members.get(pair.newcomer);
				return plays(member) ? [{ name: member.name, instrument: instruments(member) }] : [];
			})
	};
}

/** For the start page; null when there's nothing to say or it can't be read. */
export async function myBuddies(locals: App.Locals) {
	const user = feedbackUser(locals);
	if (!user) return null;
	try {
		const store = await buddyStore();
		if (!store) return null;
		const [pairs, access] = await Promise.all([running(store), getAccessList()]);
		const mine = access && sides(normalizeEmail(user.email), pairs, access.membersByEmail);
		return mine && (mine.buddy || mine.newcomers.length) ? mine : null;
	} catch (cause) {
		console.error('Reading the buddies failed:', cause);
		return null;
	}
}

export async function buddiesPage(locals: App.Locals) {
	const user = feedbackUser(locals);
	const [store, access] = await Promise.all([buddyStore(), getAccessList()]);
	const email = user && normalizeEmail(user.email);
	const member = email ? access?.membersByEmail.get(email) : undefined;
	if (!store || !access || !email || !member) return { offers: null, mine: null, manage: null };
	const [offers, pairs] = await Promise.all([store.offers(), running(store)]);
	const mine = sides(email, pairs, access.membersByEmail);
	const own = { offers: plays(member) ? offers.includes(email) : null, mine };
	if (!locals.access.rights.has(MANAGE)) return { ...own, manage: null };

	const people = access.members
		.filter(plays)
		.map((each): Player & { young: boolean } => ({ email: each.email, name: each.name, choices: parseInstruments(each.instrument ?? '', config), orchestras: each.orchestras, young: parentsOf(each.email, access.members).length > 0 }))
		.sort((a, b) => a.name.localeCompare(b.name));
	const there = new Set(people.map((each) => each.email));
	return {
		...own,
		manage: {
			people,
			offers: offers.filter((each) => there.has(each)),
			pairs: pairs.filter((pair) => there.has(pair.newcomer) && there.has(pair.buddy)).map((pair) => ({ ...pair, ends: pairEnds(pair.since) }))
		}
	};
}

async function saved<T extends object>(work: (store: BuddyStore) => Promise<T>) {
	try {
		const store = await buddyStore();
		return store ? await work(store) : fail(503, { message: t.buddies.failed });
	} catch (cause) {
		const { status, message } = notSaved('Changing the buddies', cause, t.buddies.failed);
		return fail(status, { message });
	}
}

/** "Ich helfe gern", or taking it back without `an`. */
export async function offerBuddy(locals: App.Locals, request: Request) {
	const user = feedbackUser(locals);
	const email = user && normalizeEmail(user.email);
	const on = (await request.formData()).has('an');
	if (!email || !plays((await getAccessList())?.membersByEmail.get(email))) return fail(403, { message: t.signups.signInNeeded });
	return saved(async (store) => {
		await store.setOffer(email, on);
		return { offered: on };
	});
}

export async function pairBuddies(locals: App.Locals, request: Request) {
	requireRight(locals, MANAGE);
	const data = await request.formData();
	const [newcomer, buddy] = ['neu', 'pate'].map((name) => normalizeEmail(String(data.get(name) ?? '')));
	const members = (await getAccessList())?.membersByEmail;
	const [one, other] = [members?.get(newcomer), members?.get(buddy)];
	if (!plays(one) || !plays(other) || newcomer === buddy) return fail(400, { message: t.buddies.choose });
	return saved(async (store) => {
		// Only with someone who offered: their address is given out.
		if (!(await store.offers()).includes(buddy)) return fail(409, { message: t.buddies.gone });
		await store.pair({ newcomer, buddy, since: new Date().toISOString() });
		await Promise.all([
			notify([newcomer], { title: t.buddies.push.newcomer, body: t.buddies.push.newcomerBody(other.name), url: '/patenschaften', tag: 'patenschaft' }),
			notify([buddy], { title: t.buddies.push.buddy, body: t.buddies.push.buddyBody(one.name, instruments(one)), url: '/patenschaften', tag: 'patenschaft' })
		]).catch((cause) => console.error('Telling the two of a new pair failed:', cause));
		return { paired: { newcomer: one.name, buddy: other.name } };
	});
}

export async function unpairBuddies(locals: App.Locals, request: Request) {
	requireRight(locals, MANAGE);
	const newcomer = normalizeEmail(String((await request.formData()).get('neu') ?? ''));
	return saved(async (store) => {
		await store.unpair(newcomer);
		return { ended: true };
	});
}

export const pruneBuddies = async (): Promise<void> => (await buddyStore())?.prune(daysBefore(today(), PAIR_DAYS));

/** What's kept about one member, for the preview before they're deleted and "Meine Daten herunterladen". */
export async function buddiesOf(email: string): Promise<{ offers: boolean; pairs: (Pair & { as: 'newcomer' | 'buddy' })[] }> {
	const store = await buddyStore();
	if (!store) return { offers: false, pairs: [] };
	const [offers, pairs] = await Promise.all([store.offers(), store.pairs()]);
	return {
		offers: offers.includes(email),
		pairs: pairs.filter((pair) => pair.newcomer === email || pair.buddy === email).map((pair) => ({ ...pair, as: pair.newcomer === email ? ('newcomer' as const) : ('buddy' as const) }))
	};
}
