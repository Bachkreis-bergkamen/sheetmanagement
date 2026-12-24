import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { currentStatus, normalizeEmail, playsIn, type Member } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';
import { parseInstruments } from '#lib/music/my-parts.ts';
import { passageOf, standing, summarise, type AskSummary, type HeldRehearsal, type RehearsalAsk } from '#lib/rehearsals/asks.ts';
import type { RehearsalPlan } from '#lib/rehearsals/plan.ts';
import type { D1 } from './db/sql.ts';
import { isDemo } from './env.ts';
import { feedbackUser } from './feedback.ts';
import { getLibrary, isPastConcert, namedItem, orchestraOf, type Library, type LibraryConcert } from './library.ts';
import { programFor } from './my-concerts.ts';
import { notSaved } from './not-saved.ts';
import { perDatabase } from './polls-store.ts';
import { MemoryRehearsalAskStore, SqlRehearsalAskStore, type RehearsalAskStore } from './rehearsal-asks-store.ts';
import { getAccessList, getRehearsalPlan } from './repertoire.ts';

/**
 * "Bitte proben" (#615): asked on "Meine Noten", counted on the rehearsal plan. Only the member
 * themselves ever gets their own ask back; everyone else gets numbers from `asksFor`.
 */

let demo: Promise<MemoryRehearsalAskStore> | null = null;
const sql = perDatabase((db) => new SqlRehearsalAskStore(db));

export async function rehearsalAskStore(): Promise<RehearsalAskStore | null> {
	if (isDemo()) return (demo ??= demoAsks());
	const db = (env as { DB?: D1 }).DB;
	return db ? sql(db) : null;
}

/** Back to the sample asks, with the rest of the demo. */
export function resetDemoRehearsalAsks() {
	demo = null;
}

/** For the next concert with rehearsals ahead: three violins and a flute want one piece. */
async function demoAsks() {
	const store = new MemoryRehearsalAskStore();
	const library = await getLibrary();
	const concert = library.concerts.filter((one) => canAskFor(library, one, undefined)).at(-1);
	const piece = concert?.program.find((item) => item.pieceId === 'demo-nachtmusik') ?? concert?.program.find((item) => item.pieceId);
	if (!concert || !piece?.pieceId) return store;
	const askedAt = new Date().toISOString();
	const asks = { 'greta@example.org': 'ab Takt 28', 'jonas@example.org': '', 'lea@example.org': 'Schluss, ab Takt 51', 'ida@example.org': 'Takt 5' };
	for (const [email, passage] of Object.entries(asks)) await store.save({ email, concertId: concert.id, pieceId: piece.pieceId, passage, askedAt });
	return store;
}

function rehearsalsOf(library: Library, concertId: string): ShownEvent[] {
	const { schedule } = library;
	if (!schedule.ok) return [];
	return (schedule.byId.get(concertId)?.rehearsalIds ?? []).flatMap((id) => schedule.byId.get(id) ?? []);
}

/** Whether asking still helps: a coming concert with a rehearsal of the member's orchestra ahead. */
export function canAskFor(library: Library, concert: LibraryConcert, member: Member | undefined): boolean {
	return !isPastConcert(concert, library.today) && rehearsalsOf(library, concert.id).some((event) => !event.past && (!member || playsIn(member, orchestraOf(library, event))));
}

function held(library: Library, plan: RehearsalPlan | null, concertId: string): HeldRehearsal[] {
	return rehearsalsOf(library, concertId)
		.filter((event) => event.past)
		.map((event) => ({ start: event.start, pieceIds: new Set((plan?.byEvent.get(event.id) ?? []).flatMap((entry) => namedItem(library, entry.pieceName).pieceId ?? [])) }));
}

/** For "Meine Noten": a piece's ask at a concert, by the member's own; null where they can't ask. */
export async function myAsks(locals: App.Locals, library: Library, member: Member | undefined) {
	const user = feedbackUser(locals);
	const nobody = () => null;
	if (!user || !member) return nobody;
	try {
		const store = await rehearsalAskStore();
		const plan = await getRehearsalPlan();
		// Without the plan's tab nobody would see the asks.
		if (!store || !plan) return nobody;
		const asks = await store.of(normalizeEmail(user.email));
		return (concert: LibraryConcert | undefined, pieceId: string | undefined) => {
			if (!concert || !pieceId || !canAskFor(library, concert, member)) return null;
			const mine = asks.filter((ask) => ask.concertId === concert.id && ask.pieceId === pieceId);
			const [ask] = standing(mine, held(library, plan, concert.id));
			return { concert: concert.id, passage: ask ? ask.passage : null };
		};
	} catch (cause) {
		// The page works without it.
		console.error('Reading the rehearsal asks failed:', cause);
		return nobody;
	}
}

/** For the rehearsal plan: per piece how many asked, by section where there are enough. Never a name. */
export async function asksFor(library: Library, plan: RehearsalPlan, concertId: string): Promise<Map<string, AskSummary>> {
	try {
		const [asks, access] = await Promise.all([rehearsalAskStore().then((store) => store?.forConcert(concertId) ?? []), getAccessList()]);
		if (!asks.length) return new Map();
		const sectionOf = (email: string) => {
			const member = access?.membersByEmail.get(email);
			return member && currentStatus(member, library.today) === 'aktiv' ? parseInstruments(member.instrument ?? '', config)[0]?.instrument : undefined;
		};
		return summarise(standing(asks, held(library, plan, concertId)), sectionOf, config.locale);
	} catch (cause) {
		console.error('Reading the rehearsal asks failed:', cause);
		return new Map();
	}
}

/** The form on "Meine Noten": `stueck` at `konzert`, with `stelle`; `zurueck` takes it back. */
export async function saveRehearsalAsk(locals: App.Locals, request: Request) {
	const user = feedbackUser(locals);
	if (!user) return fail(403, { askError: t.signups.signInNeeded });
	const email = normalizeEmail(user.email);
	const data = await request.formData();
	const concertId = String(data.get('konzert') ?? '');
	const pieceId = String(data.get('stueck') ?? '');
	const [store, library, access] = await Promise.all([rehearsalAskStore(), getLibrary(), getAccessList()]);
	const member = access?.membersByEmail.get(email);
	const back = data.has('zurueck');
	const concert = library.concertsById.get(concertId);
	// Taking an ask back works even when the piece has left the programme.
	const allowed = back || (!!member && !!concert && canAskFor(library, concert, member) && programFor(concert, member).some((item) => item.pieceId === pieceId));
	if (!store || !allowed) return fail(404, { askError: t.rehearsalAsks.gone });
	try {
		if (back) await store.takeBack(email, concertId, pieceId);
		else await store.save({ email, concertId, pieceId, passage: passageOf(String(data.get('stelle') ?? '')), askedAt: new Date().toISOString() });
	} catch (cause) {
		const { status, message } = notSaved('Saving a rehearsal ask', cause, t.rehearsalAsks.failed);
		return fail(status, { askError: message });
	}
	return { asked: !back };
}

/** For "Meine Daten herunterladen": what the member asked for, by name. */
export async function myRehearsalAsks(email: string): Promise<(RehearsalAsk & { concert: string; piece: string })[]> {
	const asks = (await (await rehearsalAskStore())?.of(email)) ?? [];
	if (!asks.length) return [];
	const library = await getLibrary();
	return asks.map((ask) => ({ ...ask, concert: library.concertsById.get(ask.concertId)?.title ?? ask.concertId, piece: library.piecesById.get(ask.pieceId)?.title ?? ask.pieceId }));
}
