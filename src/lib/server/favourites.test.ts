import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { memoryStore } from './db/memory.ts';

const program = [{ title: 'Egmont' }, { title: 'Bolero' }];
const concerts = new Map(
	['offen', 'geheim'].map((id) => [id, { id, title: id, program, event: { start: '2027-03-01T17:00:00+01:00', allDay: false } }])
);
let store = memoryStore();
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./env.ts', () => ({ isDemo: () => true, appEnv: () => ({}) }));
vi.mock('./auth/index.ts', () => ({ requireRight: () => {} }));
vi.mock('./members.ts', () => ({ today: () => '2027-03-02' }));
vi.mock('./public-concerts.ts', () => ({ publishedIds: async () => new Set(['offen']) }));
vi.mock('./library.ts', () => ({ getLibrary: async () => ({ concertsById: concerts }) }));

const { castVote, changeGreeting, eventFavourites, votingInFeed, waitingGreetings } = await import('./favourites.ts');
const { resetDemoStores } = await import('./feature-store.ts');
const as = (...rights: string[]) => ({ access: { rights: new Set(rights) } }) as unknown as App.Locals;
const page = (locals: App.Locals) => eventFavourites(concerts.get('offen') as never, locals);

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date('2027-03-01T19:00:00+01:00'));
	store = memoryStore();
	resetDemoStores();
});
afterEach(() => vi.useRealTimers());

it('counts votes only for a published concert, while it asks, and for a piece it plays', async () => {
	const vote = (more = {}) => castVote({ concert: 'offen', piece: 'Bolero', ...more }, '1.2.3.4');
	expect(await vote()).toEqual({ ok: true });
	expect(await vote({ concert: 'geheim' })).toMatchObject({ problem: 'closed' });
	expect(await vote({ piece: 'Nichts' })).toMatchObject({ problem: 'piece' });
	expect(await vote({ greeting: 'x'.repeat(400) })).toMatchObject({ problem: 'greeting' });
	vi.setSystemTime(new Date('2027-03-01T16:00:00+01:00'));
	expect(await vote()).toMatchObject({ problem: 'closed' });
	vi.setSystemTime(new Date('2027-03-03T00:01:00+01:00'));
	expect(await vote()).toMatchObject({ problem: 'closed' });
	expect(votingInFeed(concerts.get('offen') as never)).toBeUndefined();
});

it('stops a program that votes on and on', async () => {
	for (let i = 0; i < 150; i++) await castVote({ concert: 'offen', piece: 'Egmont' }, '1.2.3.4');
	expect(await castVote({ concert: 'offen', piece: 'Egmont' }, '1.2.3.4')).toMatchObject({ status: 429, problem: 'rate' });
	expect(await castVote({ concert: 'offen', piece: 'Egmont' }, '5.6.7.8')).toEqual({ ok: true });
});

it('shows members the result the next day, and a greeting only once let through', async () => {
	await castVote({ concert: 'offen', piece: 'Bolero', greeting: 'Danke!' }, '1.2.3.4');
	const editor = as('programme.bearbeiten');
	expect(await page(editor)).toBeNull();
	expect(await waitingGreetings(editor)).toEqual([]);
	vi.setSystemTime(new Date('2027-03-02T09:00:00+01:00'));
	expect(await page(as())).toMatchObject({ votes: 1, results: [{ title: 'Bolero' }, { title: 'Egmont' }], greetings: [], edits: false });
	expect(await waitingGreetings(as())).toEqual([]);
	expect(await waitingGreetings(editor)).toEqual([{ id: 'offen', title: 'offen', count: 1 }]);
	const [{ id }] = (await page(editor))!.greetings;
	const body = new FormData();
	body.set('id', id);
	body.set('zeigen', '1');
	await changeGreeting('offen', new Request('https://x.org', { method: 'POST', body }), editor);
	expect((await page(as()))!.greetings).toEqual([{ id, text: 'Danke!', shown: true }]);
});
