import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Right } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { MemoryTripStore } from '#lib/server/trips-store.ts';
import type { NewTrip, ParticipantStatus } from '#lib/trips/trips.ts';

/** A trip's page (/fahrten/[id], #483): who gets a place, who moves up, and what only organisers may do. */

const state = { store: new MemoryTripStore(), today: '2027-01-10' };
const notify = vi.fn();
const people = [
	{ email: 'vera@x.org', name: 'Vera', orchestras: ['EO'], children: [], status: 'aktiv' },
	{ email: 'mia@x.org', name: 'Mia', orchestras: ['EO'], children: [], status: 'aktiv' },
	{ email: 'ben@x.org', name: 'Ben', orchestras: ['EO'], children: [], status: 'aktiv' },
	{ email: 'kim@x.org', name: 'Kim', orchestras: ['A'], children: [], status: 'aktiv' },
	{ email: 'paula@x.org', name: 'Paula', orchestras: [], children: ['kim@x.org'], status: 'eltern' }
];
vi.mock('#lib/server/env.ts', () => ({ features: () => ({}), isDemo: () => false, appEnv: () => ({}), runInBackground: () => {} }));
vi.mock('#lib/server/errors.ts', () => ({ recordError: async () => {} }));
vi.mock('#lib/server/members.ts', () => ({ today: () => state.today }));
vi.mock('#lib/server/push/index.ts', () => ({ notify: (...args: unknown[]) => notify(...args) }));
vi.mock('#lib/server/trip-geo.ts', () => ({ ensureLookups: async () => null }));
vi.mock('#lib/server/repertoire.ts', () => ({ getAccessList: async () => ({ members: people, membersByEmail: new Map(people.map((one) => [one.email, one])) }) }));
vi.mock('#lib/server/library.ts', () => ({ getLibrary: async () => ({ schedule: { ok: false } }) }));
// The database binding is the test's own store; everything else about opening a trip is the real thing.
vi.mock('#lib/server/feature-store.ts', () => ({ demoState: () => () => null, featureStore: () => () => state.store }));
vi.hoisted(() => Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env: { DB: {} } } }));

const { confirmChild, decline, signUp, withdrawChild } = await import('./signup.ts');
const { moveUp, removeParticipant, removeTrip, updateTrip } = await import('./organise.ts');

const as = (email: string, { rights = [] as Right[], children = [] as string[] } = {}) =>
	({ auth: 'on', access: { user: { email, name: email }, member: true, rights: new Set<Right>(rights), parent: children.length ? { children } : undefined } }) as unknown as App.Locals;
const vera = as('vera@x.org', { rights: ['fahrten.bearbeiten'] });
const post = (fields: FormFields) => new Request('http://app/', { method: 'POST', body: formData(fields) });
const saved = { status: 303 };

const weekend: NewTrip = {
	title: 'Probenwochenende',
	kind: 'probenfahrt',
	firstDay: '2027-03-05',
	lastDay: '2027-03-07',
	orchestras: [],
	organisers: [],
	stops: [],
	lists: [],
	questions: [],
	cap: 1,
	signupUntil: '2027-02-01'
};
let id = '';
const statuses = async () => Object.fromEntries((await state.store.participants(id)).map((one) => [one.email, one.status]));
const put = (email: string, status: ParticipantStatus, signedUpAt: string, more = {}) =>
	state.store.saveParticipant({ tripId: id, email, name: email, roles: ['musiker'], status, signedUpAt, ...more });

beforeEach(async () => {
	state.store = new MemoryTripStore();
	state.today = '2027-01-10';
	notify.mockReset();
	id = (await state.store.create(weekend, 'vera@x.org')).id;
});

describe('signing up', () => {
	it('gives a place while there is one, then the waiting list', async () => {
		await expect(signUp(as('mia@x.org'), id, post({ role: 'musiker' }))).rejects.toMatchObject(saved);
		await expect(signUp(as('ben@x.org'), id, post({ role: 'musiker' }))).rejects.toMatchObject(saved);
		expect(await statuses()).toEqual({ 'mia@x.org': 'angemeldet', 'ben@x.org': 'warteliste' });
	});

	it('gives the last place to one of two who sign up at the same moment', async () => {
		await Promise.allSettled([signUp(as('mia@x.org'), id, post({ role: 'musiker' })), signUp(as('ben@x.org'), id, post({ role: 'musiker' }))]);
		expect(Object.values(await statuses()).sort()).toEqual(['angemeldet', 'warteliste']);
	});

	it('keeps the turn on the waiting list when the sign-up is changed', async () => {
		await put('mia@x.org', 'angemeldet', '2027-01-01');
		await put('ben@x.org', 'warteliste', '2027-01-02');
		await expect(signUp(as('ben@x.org'), id, post({ role: 'fahrer', note: 'Kombi' }))).rejects.toMatchObject(saved);
		const ben = (await state.store.participants(id)).find((one) => one.email === 'ben@x.org');
		expect(ben).toMatchObject({ status: 'warteliste', signedUpAt: '2027-01-02', roles: ['fahrer'], note: 'Kombi' });
	});

	it('is refused after the deadline, and so is a no', async () => {
		state.today = '2027-02-02';
		const closed = { status: 409, data: { error: t.trips.signup.problems.closed } };
		expect(await signUp(as('mia@x.org'), id, post({ role: 'musiker' }))).toMatchObject(closed);
		expect(await decline(as('mia@x.org'), id)).toMatchObject(closed);
		expect(await statuses()).toEqual({});
	});

	it('lets a young member come as a player only', async () => {
		expect(await signUp(as('kim@x.org'), id, post({ role: 'betreuer' }))).toMatchObject({ status: 400, data: { error: t.trips.signup.problems.young } });
	});
});

describe('a place that becomes free', () => {
	beforeEach(async () => {
		await put('mia@x.org', 'angemeldet', '2027-01-01');
		await put('ben@x.org', 'warteliste', '2027-01-03');
		await put('kim@x.org', 'warteliste', '2027-01-02');
	});

	it('goes to whoever has waited longest, who is told', async () => {
		await expect(decline(as('mia@x.org'), id)).rejects.toMatchObject(saved);
		expect(await statuses()).toEqual({ 'mia@x.org': 'abgemeldet', 'kim@x.org': 'angemeldet', 'ben@x.org': 'warteliste' });
		expect(notify).toHaveBeenCalledExactlyOnceWith(['kim@x.org'], expect.objectContaining({ url: `/fahrten/${id}` }));
	});

	it('moves nobody up when someone on the waiting list says no', async () => {
		await expect(decline(as('kim@x.org'), id)).rejects.toMatchObject(saved);
		expect(await statuses()).toMatchObject({ 'mia@x.org': 'angemeldet', 'ben@x.org': 'warteliste' });
		expect(notify).not.toHaveBeenCalled();
	});

	it('is also filled when organisers remove someone or raise the limit', async () => {
		await removeParticipant(vera, id, post({ email: 'mia@x.org' }));
		expect(await statuses()).toEqual({ 'kim@x.org': 'angemeldet', 'ben@x.org': 'warteliste' });
		await updateTrip(vera, id, post({ title: 'Probenwochenende', kind: 'probenfahrt', firstDay: '2027-03-05', lastDay: '2027-03-07', cap: '2' }));
		expect(await statuses()).toEqual({ 'kim@x.org': 'angemeldet', 'ben@x.org': 'angemeldet' });
	});
});

describe('parents', () => {
	const paula = as('paula@x.org', { children: ['kim@x.org'] });

	it('confirm their own child; changing the sign-up keeps it, a no ends it', async () => {
		await put('kim@x.org', 'angemeldet', '2027-01-01');
		const kim = async () => (await state.store.participants(id)).find((one) => one.email === 'kim@x.org');
		expect(await confirmChild(paula, id, post({ child: 'KIM@x.org' }))).toEqual({ saved: true });
		expect(await kim()).toMatchObject({ parentConfirmedBy: 'paula@x.org' });
		await expect(signUp(as('kim@x.org'), id, post({ role: 'musiker', note: 'Cello im Bus' }))).rejects.toMatchObject(saved);
		expect(await kim()).toMatchObject({ parentConfirmedBy: 'paula@x.org' });
		await expect(decline(as('kim@x.org'), id)).rejects.toMatchObject(saved);
		expect((await kim())?.parentConfirmedBy).toBeUndefined();
	});

	it("can't confirm or withdraw someone else's child", async () => {
		await put('mia@x.org', 'angemeldet', '2027-01-01');
		await put('kim@x.org', 'warteliste', '2027-01-01');
		await expect(confirmChild(paula, id, post({ child: 'mia@x.org' }))).rejects.toMatchObject({ status: 403 });
		await expect(withdrawChild(paula, id, post({ child: 'mia@x.org' }))).rejects.toMatchObject({ status: 403 });
		expect(await statuses()).toMatchObject({ 'mia@x.org': 'angemeldet' });
	});
});

describe('organising', () => {
	it('is refused for everyone else', async () => {
		await put('ben@x.org', 'warteliste', '2027-01-01');
		const mia = as('mia@x.org');
		for (const attempt of [
			() => updateTrip(mia, id, post({ title: 'Meins' })),
			() => moveUp(mia, id, post({ email: 'ben@x.org' })),
			() => removeParticipant(mia, id, post({ email: 'ben@x.org' })),
			() => removeTrip(mia, id)
		]) {
			await expect(attempt()).rejects.toMatchObject({ status: 403 });
		}
		expect(await statuses()).toEqual({ 'ben@x.org': 'warteliste' });
		expect(await state.store.get(id)).toMatchObject({ title: 'Probenwochenende' });
	});

	it('may give a place beyond the limit', async () => {
		await put('mia@x.org', 'angemeldet', '2027-01-01');
		await put('ben@x.org', 'warteliste', '2027-01-02');
		await moveUp(vera, id, post({ email: 'ben@x.org' }));
		expect(await statuses()).toEqual({ 'mia@x.org': 'angemeldet', 'ben@x.org': 'angemeldet' });
		expect(notify).toHaveBeenCalledOnce();
	});
});
