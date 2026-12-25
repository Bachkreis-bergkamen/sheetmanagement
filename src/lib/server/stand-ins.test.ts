import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { formData } from '#lib/testing/form.ts';

/** Someone helping out at one concert with a link of their own (#620). */

const state = vi.hoisted(() => ({ kept: new Map<string, string>(), today: '2027-03-01', start: '2027-03-01T18:00:00+01:00', end: '2027-03-01T20:00:00+01:00' }));
const event = () =>
	({ id: 'k', type: 'konzert', displayTitle: 'Galakonzert', start: state.start, end: state.end, allDay: false, past: false, date: { long: '1. März', time: '18:00' }, location: 'Aula', rehearsalIds: ['r1', 'r2'] }) as unknown as ShownEvent;
const rehearsal = (id: string, past: boolean) => ({ ...event(), id, displayTitle: `Probe ${id}`, past, rehearsalIds: [] });
const pdf = (id: string, instrument: string, numbers: number[] = []) => ({
	id,
	label: [instrument, ...numbers].join(' '),
	mimeType: 'application/pdf',
	notes: [],
	instruments: [instrument],
	voices: [{ instrument, numbers }],
	kind: 'stimme',
	status: 'ok'
});
const byId = () => new Map([event(), rehearsal('r1', true), rehearsal('r2', false)].map((one) => [one.id, one]));

vi.mock('./db/index.ts', () => ({ getStore: () => ({ getState: async (key: string) => state.kept.get(key) ?? null, setState: async (key: string, value: string) => void state.kept.set(key, value) }) }));
vi.mock('./auth/index.ts', () => ({
	authConfig: () => ({ mode: 'on', sessionSecret: 's'.repeat(32) }),
	requireRight: (locals: App.Locals, right: 'programme.bearbeiten') => {
		if (!locals.access.rights.has(right)) throw new Error('403');
	}
}));
vi.mock('./members.ts', () => ({ today: () => state.today }));
vi.mock('./date-info.ts', () => ({ allDateInfo: async () => new Map([['k', { wear: 'Schwarz' }]]) }));
vi.mock('./schedule.ts', () => ({ getSchedule: async () => ({ ok: true, byId: byId() }) }));
vi.mock('./repertoire.ts', async () => ({
	getMusicConfig: async () => (await import('#lib/config/index.ts')).config,
	getPartAssignments: async () => ({ assignments: [] }),
	getRehearsalPlan: async () => ({ byEvent: new Map([['r2', [{ pieceName: 'Egmont' }]]]) })
}));
vi.mock('./library.ts', () => ({
	namedItem: (_: unknown, title: string) => ({ title }),
	getLibrary: async () => ({
		schedule: { ok: true, byId: byId() },
		concertsById: new Map([['k', { orchestras: ['EO'], program: [{ pieceId: 'p', title: 'Egmont', subtitle: 'Beethoven' }] }]]),
		piecesById: new Map([['p', { detail: { parts: [pdf('g1', 'Geige', [1]), pdf('g2', 'Geige', [2]), pdf('ob', 'Oboe')], sections: [] } }]])
	})
}));

const { blockStandInLink, createStandInLink, pruneStandIns, standInHasPart, standInLinks, standInView } = await import('./stand-ins.ts');
const { changeEdits, editsOf } = await import('./seating-edits.ts');

const as = (...rights: string[]) => ({ auth: 'on', access: { rights: new Set(rights) } }) as unknown as App.Locals;
const planner = as('programme.bearbeiten');
const post = (id: string) => new Request('http://app/', { method: 'POST', body: formData({ id }) });
const links = async () => (await standInLinks(planner, event(), await editsOf('k'), 'https://app'))!;
const token = async () => {
	await createStandInLink('k', post('a'), planner);
	return (await links())[0].url!.split('/').pop()!;
};

beforeEach(async () => {
	state.kept.clear();
	Object.assign(state, { today: '2027-03-01', start: '2027-03-01T18:00:00+01:00', end: '2027-03-01T20:00:00+01:00' });
	await changeEdits('k', { kind: 'addPerson', id: 'a', name: 'Gerd Gast', instrument: 'Geige', number: 2 });
	await changeEdits('k', { kind: 'addPerson', id: 'b', name: 'Mia Mitglied', instrument: 'Oboe' });
});

describe("a stand-in's link", () => {
	it('shows the concert, the rehearsals ahead and only their own parts', async () => {
		const link = await token();
		expect(await standInView(link)).toMatchObject({
			firstName: 'Gerd',
			concert: { title: 'Galakonzert', location: 'Aula', info: [{ key: 'wear', text: 'Schwarz' }] },
			rehearsals: [{ id: 'r2', pieces: ['Egmont'] }],
			program: [{ title: 'Egmont', parts: [{ id: 'g2' }] }]
		});
		expect(JSON.stringify(await standInView(link))).not.toContain('Mia');
		expect(await standInHasPart(link, 'g2')).toBe(true);
		expect(await standInHasPart(link, 'g1')).toBe(false);
	});

	it('ends when it is blocked, made anew, or the person is taken off the plan', async () => {
		const first = await token();
		const second = await token();
		expect(await standInView(first)).toBeNull();
		await blockStandInLink('k', post('a'), planner);
		expect(await standInView(second)).toBeNull();
		expect((await links())[0].url).toBeNull();
		const third = await token();
		await changeEdits('k', { kind: 'removePerson', id: 'a' });
		expect(await standInView(third)).toBeNull();
		expect(await standInHasPart(third, 'g2')).toBe(false);
	});

	it('works on the day of the concert, not the day after, and a changed one not at all', async () => {
		const link = await token();
		expect(await standInView(`x${link}`)).toBeNull();
		state.today = '2027-03-02';
		expect(await standInView(link)).toBeNull();
		expect(await standInHasPart(link, 'g2')).toBe(false);
		expect(await createStandInLink('k', post('a'), planner)).toMatchObject({ status: 404 });
	});

	it('is only for those who plan the programme to give', async () => {
		const seesSignups = as('anmeldungen.sehen');
		expect(await standInLinks(seesSignups, event(), await editsOf('k'), 'https://app')).toBeNull();
		await expect(createStandInLink('k', post('a'), seesSignups)).rejects.toThrow('403');
	});
});

describe('the day after the concert', () => {
	it('whoever had a link is gone from the plan, also a blocked one; others put down by hand stay', async () => {
		await token();
		await blockStandInLink('k', post('a'), planner);
		await pruneStandIns();
		expect((await editsOf('k')).people).toHaveLength(2);
		state.today = '2027-03-02';
		await pruneStandIns();
		expect((await editsOf('k')).people.map((person) => person.name)).toEqual(['Mia Mitglied']);
		expect(state.kept.get('aushilfen')).toBe('{}');
	});

	it('counts from the new day when the concert was moved', async () => {
		const link = await token();
		Object.assign(state, { today: '2027-03-02', start: '2027-03-08T18:00:00+01:00', end: '2027-03-08T20:00:00+01:00' });
		await pruneStandIns();
		expect(await standInView(link)).not.toBeNull();
		expect(state.kept.get('aushilfen')).toBe('{"k":"2027-03-08"}');
	});
});
