import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RehearsalPlan } from '#lib/rehearsals/plan.ts';
import type { Library, LibraryConcert } from './library.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { MemoryRehearsalAskStore } from './rehearsal-asks-store.ts';

// What `cloudflare:workers` reads outside a Worker (the adapter's stand-in for dev and tests).
const store = vi.hoisted(() => {
	Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env: { DB: {} } } });
	return { current: null as unknown };
});
vi.mock('./env.ts', () => ({ isDemo: () => false, isOn: () => true, appEnv: () => ({}) }));
vi.mock('./feature-store.ts', () => ({ demoState: () => () => null, featureStore: () => () => store.current }));
vi.mock('./feedback.ts', () => ({ feedbackUser: (locals: App.Locals) => locals.access.user }));

const names = ['a', 'b', 'c', 'd'];
const members = new Map(names.map((name) => [`${name}@x.org`, { email: `${name}@x.org`, name, instrument: name === 'd' ? 'Oboe' : 'Geige II', orchestras: ['A'], status: 'aktiv' }]));
const plan = { byEvent: new Map([['p1', [{ row: 2, pieceName: 'Egmont' }]]]) } as unknown as RehearsalPlan;
vi.mock('./repertoire.ts', () => ({ getAccessList: async () => ({ membersByEmail: members }), getRehearsalPlan: async () => plan }));

const PAST = '2026-01-09T19:00:00+01:00';
const event = (id: string, past: boolean, more = {}) => ({ id, past, start: past ? PAST : '2027-02-01T19:00:00+01:00', type: 'probe', orchestra: 'A', ...more });
const concert = (id: string, date: string) => ({ id, title: id, date, dateKey: date, orchestra: 'A', orchestras: ['A'], program: [{ title: 'Egmont', pieceId: 'egmont' }], event: { past: date < '2027-01-10' } }) as unknown as LibraryConcert;
const concerts = [concert('k1', '2027-03-01'), concert('done', '2026-10-01')];
const library = {
	today: '2027-01-10',
	concerts,
	concertsById: new Map(concerts.map((one) => [one.id, one])),
	piecesById: new Map([['egmont', { id: 'egmont', title: 'Egmont' }]]),
	piecesByName: new Map([['egmont', { id: 'egmont', title: 'Egmont' }]]),
	schedule: { ok: true, byId: new Map([event('k1', false, { rehearsalIds: ['p1', 'p2'] }), event('done', true, { rehearsalIds: ['p1'] }), event('p1', true), event('p2', false)].map((one) => [one.id, one])) }
} as unknown as Library;
vi.mock('./library.ts', async (original) => ({ ...(await original<object>()), getLibrary: async () => library }));

const { asksFor, myAsks, myRehearsalAsks, saveRehearsalAsk } = await import('./rehearsal-asks.ts');

const as = (name: string) => ({ access: { user: { email: `${name}@x.org`, name }, member: true } }) as unknown as App.Locals;
const post = (fields: FormFields) => new Request('http://app/', { method: 'POST', body: formData(fields) });
const mine = async (name: string) => (await myAsks(as(name), library, members.get(`${name}@x.org`) as never))(concerts[0], 'egmont');

beforeEach(() => {
	store.current = new MemoryRehearsalAskStore();
});

describe('"Bitte proben"', () => {
	it('is asked, seen by the member alone, and taken back', async () => {
		expect(await mine('a')).toEqual({ concert: 'k1', passage: null });
		expect(await saveRehearsalAsk(as('a'), post({ konzert: 'k1', stueck: 'egmont', stelle: ' ab  Takt 40 ' }))).toEqual({ asked: true });
		expect(await mine('a')).toEqual({ concert: 'k1', passage: 'ab Takt 40' });
		expect(await mine('b')).toEqual({ concert: 'k1', passage: null });
		expect(await myRehearsalAsks('a@x.org')).toMatchObject([{ concert: 'k1', piece: 'Egmont', passage: 'ab Takt 40' }]);
		expect(await saveRehearsalAsk(as('a'), post({ konzert: 'k1', stueck: 'egmont', zurueck: '1' }))).toEqual({ asked: false });
		expect(await mine('a')).toEqual({ concert: 'k1', passage: null });
	});

	it('is refused for a past concert, a piece not on the programme and strangers', async () => {
		expect(await saveRehearsalAsk(as('a'), post({ konzert: 'done', stueck: 'egmont' }))).toMatchObject({ status: 404 });
		expect(await saveRehearsalAsk(as('a'), post({ konzert: 'k1', stueck: 'jesu' }))).toMatchObject({ status: 404 });
		expect(await saveRehearsalAsk(as('nobody'), post({ konzert: 'k1', stueck: 'egmont' }))).toMatchObject({ status: 404 });
		expect(await saveRehearsalAsk({ access: { user: null } } as unknown as App.Locals, post({ konzert: 'k1', stueck: 'egmont' }))).toMatchObject({ status: 403 });
	});

	it('gives the planner numbers and never who asked', async () => {
		for (const name of names) await saveRehearsalAsk(as(name), post({ konzert: 'k1', stueck: 'egmont', stelle: `Stelle ${name}` }));
		const asks = await asksFor(library, plan, 'k1');
		expect(asks.get('egmont')).toEqual({ total: 4, sections: [{ instrument: 'Geige', count: 3, passages: ['Stelle a', 'Stelle b', 'Stelle c'] }] });
		expect(JSON.stringify([...asks])).not.toMatch(/@|Oboe|Stelle d/);
	});

	it('is gone once the piece was rehearsed', async () => {
		await (store.current as MemoryRehearsalAskStore).save({ email: 'a@x.org', concertId: 'k1', pieceId: 'egmont', passage: '', askedAt: '2026-01-08T12:00:00.000Z' });
		expect(await mine('a')).toEqual({ concert: 'k1', passage: null });
		expect((await asksFor(library, plan, 'k1')).size).toBe(0);
	});
});
