import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { goesOn, inOrder, KEEP_DAYS, type Newcomer } from '#lib/newcomers/newcomers.ts';
import { daysBefore } from '#lib/page-counts.ts';
import { authConfig } from './auth/index.ts';
import { createInvite, dropExpired, inviteUrl } from './auth/invites.ts';
import type { D1 } from './db/sql.ts';
import { isDemo } from './env.ts';
import { today } from './members.ts';
import { MemoryNewcomerStore, SqlNewcomerStore, type NewcomerStore } from './newcomers-store.ts';
import { notSaved } from './not-saved.ts';
import { perDatabase } from './polls-store.ts';

/**
 * /admin/mitspielen (#621): who asked to play along on the website, until they're answered and
 * invited. The website's message puts them here (website-message.ts); nobody is written to by the app.
 */

let demo: Promise<MemoryNewcomerStore> | null = null;
const sql = perDatabase((db) => new SqlNewcomerStore(db));

export async function newcomerStore(): Promise<NewcomerStore | null> {
	if (isDemo()) return (demo ??= demoNewcomers());
	const db = (env as { DB?: D1 }).DB;
	return db ? sql(db) : null;
}

/** Back to the sample requests, with the rest of the demo. */
export function resetDemoNewcomers() {
	demo = null;
}

async function demoNewcomers() {
	const store = new MemoryNewcomerStore();
	const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
	await store.add({ email: 'frieda.fagott@example.org', name: 'Frieda Fagott', instrument: 'Fagott', orchestra: 'A', askedAt: daysAgo(2) });
	await store.add({ email: 'otto@example.org', name: 'Otto Oboe', instrument: 'Oboe', orchestra: 'EO', askedAt: daysAgo(9) });
	await store.setAnswered('otto@example.org', daysAgo(7));
	return store;
}

/** Those still kept: a request past its day is gone even if the job hasn't run yet. */
async function kept(): Promise<Newcomer[]> {
	const list = (await (await newcomerStore())?.list()) ?? [];
	const from = daysBefore(today(), KEEP_DAYS);
	return inOrder(list.filter((person) => person.askedAt >= from));
}

/** For "Zu erledigen": those nobody answered yet; none when they can't be read. */
export async function waitingNewcomers(): Promise<Newcomer[]> {
	try {
		return (await kept()).filter((person) => !person.answeredAt);
	} catch (cause) {
		console.error('Reading the requests to play along failed:', cause);
		return [];
	}
}

export async function newcomersPage() {
	return { keepDays: KEEP_DAYS, canInvite: authConfig().mode === 'on', people: (await kept()).map((person) => ({ ...person, goesOn: goesOn(person.askedAt) })) };
}

/** Requests past their day, and invitations past theirs, which hold the same details. */
export async function pruneNewcomers(): Promise<void> {
	await (await newcomerStore())?.prune(daysBefore(today(), KEEP_DAYS));
	await dropExpired();
}

/** The forms on the page: one change to one request. */
async function change<T extends object>(request: Request, work: (person: Newcomer, store: NewcomerStore, data: FormData) => Promise<T>) {
	const data = await request.formData();
	const email = normalizeEmail(String(data.get('email') ?? '').slice(0, 200));
	try {
		const store = await newcomerStore();
		const person = (await store?.list())?.find((each) => each.email === email);
		if (!store || !person) return fail(404, { message: t.newcomers.gone });
		return await work(person, store, data);
	} catch (cause) {
		const { status, message } = notSaved('Changing a request to play along', cause, t.newcomers.failed);
		return fail(status, { message });
	}
}

/** "Beantwortet", or back with `offen`. */
export const answerNewcomer = (request: Request) =>
	change(request, async ({ email }, store, data) => {
		await store.setAnswered(email, data.has('offen') ? null : new Date().toISOString());
		return { saved: true };
	});

export const removeNewcomer = (request: Request) =>
	change(request, async ({ email }, store) => {
		await store.remove(email);
		return { removed: true };
	});

/** An invitation with their details filled in; from then on the request is done and goes at once. */
export async function inviteNewcomer(request: Request, origin: string, by: string) {
	if (authConfig().mode !== 'on') return fail(400, { message: t.admin.linkUnavailable });
	return change(request, async ({ email, name, instrument, orchestra }, store) => {
		const invite = await createInvite({ label: [name, instrument].filter(Boolean).join(', '), groups: '', by, orchestra, person: { name, email, instrument } });
		await store.remove(email);
		return { invited: { email, name, url: inviteUrl(origin, invite.id) } };
	});
}
