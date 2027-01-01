import { beforeEach, expect, it, vi } from 'vitest';
import type { Planted } from '#lib/practice/forest.ts';

/** The forest page (#665): whose trees stand in it. */

const member = (email: string, ...orchestras: string[]) => ({ email, orchestras });
const members = [member('both@x.org', 'EO', 'A'), member('a@x.org', 'A'), member('eo@x.org', 'EO')];
const planted = (email: string): Planted => ({ email, total: 7200, since: 3600 });
const state = { orchestra: 'A' as string | undefined, trees: [] as Planted[] };

vi.mock('cloudflare:workers', () => ({ env: {} }));
vi.mock('./feedback.ts', () => ({ feedbackUser: (locals: App.Locals) => locals.access.user }));
vi.mock('./members.ts', () => ({ today: () => '2027-01-01' }));
vi.mock('./repertoire.ts', () => ({ getAccessList: async () => ({ membersByEmail: new Map(members.map((each) => [each.email, each])) }) }));
vi.mock('./library.ts', () => ({
	isPastConcert: () => false,
	getLibrary: async () => ({ today: '2027-01-01', concerts: [{ title: 'Sevilla', dateKey: '2027-02-12', orchestra: state.orchestra, orchestras: state.orchestra ? [state.orchestra] : [] }] })
}));
vi.mock('./db/index.ts', () => ({ getStore: () => ({ practiceOn: async () => true, inForest: async () => true, forest: async () => state.trees }) }));

const { forestPage } = await import('./forest.ts');
const seenBy = async (email: string) => (await forestPage({ access: { user: { email }, member: true } } as unknown as App.Locals))!;

beforeEach(() => {
	state.orchestra = 'A';
	state.trees = members.map(({ email }) => planted(email));
});

it('keeps every tree when the next concert is one orchestra’s alone', async () => {
	for (const { email } of members) expect((await seenBy(email)).forest?.trees).toHaveLength(3);
	const { forest, concert } = await seenBy('both@x.org');
	expect(concert?.title).toBe('Sevilla');
	expect(forest?.goal?.done).toBe(3);
	// Naming the orchestra later changes nothing.
	state.orchestra = undefined;
	expect((await seenBy('both@x.org')).forest).toEqual(forest);
});

it('leaves out trees of those who are no longer members', async () => {
	state.trees = [...state.trees, planted('gone@x.org')];
	expect((await seenBy('a@x.org')).forest?.trees).toHaveLength(3);
});
