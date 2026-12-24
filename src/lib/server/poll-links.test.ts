import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formData } from '#lib/testing/form.ts';
import type { NewPoll, Poll } from '#lib/polls/polls.ts';
import { MemoryPollStore } from './polls-store.ts';

/** Answering a date poll from a personal link, without signing in. */

const member = (email: string, name: string, groups: string[], status = 'aktiv') => ({ email, name, groups, status });
const state = { store: new MemoryPollStore(), secret: 's'.repeat(32), today: '2027-01-10', members: [] as ReturnType<typeof member>[] };
vi.mock('./auth/index.ts', () => ({ authConfig: () => ({ mode: 'on', sessionSecret: state.secret }) }));
vi.mock('./members.ts', () => ({ today: () => state.today }));
vi.mock('./polls.ts', () => ({ pollStore: () => state.store }));
vi.mock('./repertoire.ts', () => ({ getAccessList: async () => ({ members: state.members, membersByEmail: new Map(state.members.map((one) => [one.email, one])) }) }));

const { answerByLink, personalLinks, pollByLink, pollPeople } = await import('./poll-links.ts');

const weekend: NewPoll = {
	title: 'Probenwochenende',
	options: [
		{ id: 'o1', date: '2027-03-06' },
		{ id: 'o2', date: '2027-03-13' }
	],
	groups: ['Orga'],
	deadline: '2027-01-20'
};
const vera = { email: 'vera@example.org', name: 'Vera Beispiel' };
let poll: Poll;
const tokens = async () => Object.fromEntries((await personalLinks(poll, await pollPeople(poll), new Set(), 'https://app')).map((link) => [link.name, link.url.split('/').pop()!]));

beforeEach(async () => {
	state.store = new MemoryPollStore();
	state.secret = 's'.repeat(32);
	state.today = '2027-01-10';
	state.members = [
		member('tim@example.org', 'Tim Trompeter', ['Orga']),
		member('ida@example.org', 'Ida Bratsche', ['orga', 'Dirigat']),
		member('mia@example.org', 'Mia Beispiel', ['Geigen']),
		member('admin@example.org', 'Admin', ['Orga'], 'verwaltung'),
		member('old@example.org', 'Ehemalige', ['Orga'], 'inaktiv')
	];
	poll = await state.store.create(weekend, vera);
});

describe('a personal link to a date poll', () => {
	it('is there for everyone the poll asks, one each', async () => {
		const links = await tokens();
		expect(Object.keys(links)).toEqual(['Tim Trompeter', 'Ida Bratsche']);
		expect(new Set(Object.values(links)).size).toBe(2);
	});

	it('saves the answer as that person, the same one the app shows and changes', async () => {
		const token = (await tokens())['Tim Trompeter'];
		await state.store.respond(poll.id, { email: 'tim@example.org', name: 'Tim Trompeter', choices: { o1: 'no' }, updatedAt: '2027-01-02T10:00:00Z' });
		expect(await answerByLink(token, formData({ 'choice:o1': 'yes', 'choice:o2': 'maybe', comment: 'Ab 10 Uhr' }))).toBe('saved');
		const { responses } = (await state.store.get(poll.id))!;
		expect(responses).toMatchObject([{ email: 'tim@example.org', name: 'Tim Trompeter', choices: { o1: 'yes', o2: 'maybe' }, comment: 'Ab 10 Uhr' }]);
	});

	it('shows the person’s own answer and nothing of the others', async () => {
		await state.store.respond(poll.id, { email: 'ida@example.org', name: 'Ida Bratsche', choices: { o1: 'yes' }, comment: 'Geheim', updatedAt: '2027-01-02T10:00:00Z' });
		const shown = await pollByLink((await tokens())['Tim Trompeter']);
		expect(shown).toMatchObject({ title: 'Probenwochenende', firstName: 'Tim', choices: {}, comment: '', open: true });
		expect(JSON.stringify(shown)).not.toMatch(/Ida|Geheim|@/);
	});

	it('answers nothing once the poll is closed or its deadline has passed', async () => {
		const token = (await tokens())['Tim Trompeter'];
		state.today = '2027-01-21';
		expect(await answerByLink(token, formData({ 'choice:o1': 'yes' }))).toBe('closed');
		state.today = '2027-01-10';
		await state.store.close(poll.id, ['o1']);
		expect(await answerByLink(token, formData({ 'choice:o1': 'yes' }))).toBe('closed');
		expect(await pollByLink(token)).toMatchObject({ open: false, chosen: [{ option: { id: 'o1' }, calendarUrl: expect.stringContaining('dates=20270306/20270307'.replace('/', '%2F')) }] });
		expect((await state.store.get(poll.id))!.responses).toEqual([]);
	});

	it('ends when the person leaves the group or the poll is deleted, and can’t be made up', async () => {
		const links = await tokens();
		expect(await pollByLink(`${links['Tim Trompeter']}x`)).toBeNull();
		state.members[0].groups = ['Blech'];
		expect(await pollByLink(links['Tim Trompeter'])).toBeNull();
		expect(await answerByLink(links['Tim Trompeter'], formData({ 'choice:o1': 'yes' }))).toBe('invalid');
		await state.store.remove(poll.id);
		expect(await pollByLink(links['Ida Bratsche'])).toBeNull();
	});

	it('isn’t offered while links can’t be signed', async () => {
		state.secret = '';
		expect(await tokens()).toEqual({});
	});
});
