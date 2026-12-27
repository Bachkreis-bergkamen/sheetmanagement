import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Member } from '#lib/access/access.ts';

/** Members arranging a sectional with their own section (#622), against the demo's store. */

const member = (name: string, instrument: string, more: Partial<Member> = {}) =>
	({ email: `${name}@example.org`, name, instrument, groups: [], roles: [], orchestras: ['EO'], status: 'aktiv', ...more }) as unknown as Member;
const state = { today: '2027-01-10', members: [] as Member[] };
vi.mock('cloudflare:workers', () => ({ env: {} }));
vi.mock('./env.ts', () => ({ isDemo: () => true }));
vi.mock('./members.ts', () => ({ today: () => state.today }));
vi.mock('./repertoire.ts', () => ({ getAccessList: async () => ({ members: state.members, membersByEmail: new Map(state.members.map((one) => [one.email, one])) }) }));

const { agreedSectionals, pollStore, pollViewer, proposalChoices, proposeSectional, pruneSectionals, unansweredPolls, visiblePolls } = await import('./polls.ts');
const { resetDemoStores } = await import('./feature-store.ts');

const as = (name: string, rights: string[] = []) =>
	({ access: { user: { email: `${name}@example.org`, name }, member: state.members.find((one) => one.name === name), rights: new Set(rights) } }) as unknown as App.Locals;
function proposal(section = 'Geige II', dates = ['2027-01-20', '2027-01-21']) {
	const data = new FormData();
	data.set('section', section);
	data.set('place', 'Musikraum');
	data.set('note', 'ab Takt 40');
	for (const date of dates) {
		data.append('date', date);
		data.append('start', '18:00');
		data.append('end', '19:00');
	}
	return data;
}
const titles = async (name: string) => (await visiblePolls(as(name))).filter((poll) => poll.sectional).map((poll) => poll.title);

beforeEach(() => {
	resetDemoStores();
	state.today = '2027-01-10';
	state.members = [member('mia', 'Geige II'), member('greta', 'Geige II'), member('jonas', 'Geige I'), member('anna', 'Geige II', { orchestras: ['A'] }), member('ida', 'Flöte'), member('vera', '', { status: 'verwaltung' })];
});

describe('a sectional a member proposes', () => {
	it('waits for the own section alone; planners see it without being asked', async () => {
		const made = await proposeSectional(as('mia'), proposal());
		expect(made).toHaveProperty('id');
		expect((await unansweredPolls(as('greta'), state.today)).map((poll) => poll.title)).toEqual(['Stimmprobe Geige II']);
		for (const name of ['jonas', 'anna', 'ida']) expect(await titles(name)).toEqual([]);
		const planner = as('vera', ['termine.planen']);
		expect((await visiblePolls(planner)).some((poll) => poll.sectional)).toBe(true);
		expect((await unansweredPolls(planner, state.today)).some((poll) => poll.sectional)).toBe(false);
	});

	it('says how many others are asked, and needs one', async () => {
		expect((await proposalChoices(as('mia')))?.others).toEqual([
			{ section: 'Geige II', orchestra: 'EO', count: 1 },
			{ section: 'Geige', orchestra: 'EO', count: 2 }
		]);
		expect(await proposeSectional(as('ida'), proposal('Flöte'))).toMatchObject({ status: 400 });
		expect(await proposalChoices(as('vera'))).toBeNull();
		expect(await proposeSectional(as('vera'), proposal())).toMatchObject({ status: 403 });
	});

	it('turns down other sections, past dates, a single date and too many at once', async () => {
		expect(await proposeSectional(as('mia'), proposal('Flöte'))).toMatchObject({ status: 400 });
		expect(await proposeSectional(as('mia'), proposal('Geige', ['2027-01-09', '2027-01-20']))).toMatchObject({ status: 400 });
		expect(await proposeSectional(as('mia'), proposal('Geige', ['2027-01-20']))).toMatchObject({ status: 400 });
		await proposeSectional(as('mia'), proposal());
		await proposeSectional(as('mia'), proposal('Geige'));
		expect(await proposeSectional(as('mia'), proposal())).toMatchObject({ status: 409 });
		// Once the proposed dates are over, they no longer count.
		state.today = '2027-01-22';
		expect(await proposeSectional(as('mia'), proposal('Geige', ['2027-02-01', '2027-02-02']))).toHaveProperty('id');
	});

	it('shows the chosen date in the calendar of that section, and goes a month after it', async () => {
		const made = (await proposeSectional(as('mia'), proposal())) as { id: string };
		await pollStore()!.close(made.id, ['o2']);
		const agreed = async (name: string, rights: string[] = []) => {
			const locals = as(name, rights);
			return agreedSectionals(await visiblePolls(locals), (await pollViewer(locals))!).map((poll) => poll.options.map((option) => option.date));
		};
		expect(await agreed('greta')).toEqual([['2027-01-21']]);
		expect(await agreed('vera', ['termine.planen'])).toEqual([]);
		state.today = '2027-02-20';
		await pruneSectionals();
		expect(await titles('mia')).toHaveLength(1);
		state.today = '2027-02-21';
		await pruneSectionals();
		expect(await titles('mia')).toHaveLength(0);
		// The organisers' polls stay.
		expect(await pollStore()!.list()).toHaveLength(1);
	});
});
