import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { memoryStore } from './db/memory.ts';
import type { Library } from './library.ts';

let store = memoryStore();
vi.mock('./db/index.ts', () => ({ getStore: () => store }));

const { canBeOpen, openRehearsals, openState, setOpen } = await import('./open-rehearsals.ts');

const rehearsal = (id: string, change: Partial<ShownEvent> = {}) =>
	({ id, type: 'probe', past: false, tentative: false, allDay: false, start: `2027-01-1${id}T19:00:00+01:00`, end: `2027-01-1${id}T21:00:00+01:00`, location: 'Aula', description: 'Schlüssel beim Hausmeister', orchestra: 'EO', rehearsalIds: [], ...change }) as unknown as ShownEvent;

const library = (events: ShownEvent[]) =>
	({ schedule: { ok: true, events, byId: new Map(events.map((event) => [event.id, event])) }, concertsById: new Map(), piecesById: new Map([['p', { composer: 'Edvard Grieg' }]]) }) as unknown as Library;
const planned = (id: string) => (id === '1' ? [{ title: 'Morgenstimmung', pieceId: 'p' }, { title: 'Zugabe' }] : []);
const all = new Set(['1', '2', '3']);

beforeEach(() => {
	store = memoryStore();
});

describe('open rehearsals', () => {
	it('are never those of young players, not even together with grown-ups', () => {
		expect(canBeOpen(rehearsal('1'), 'EO')).toBe(true);
		for (const orchestra of ['A', 'B', 'EO, A', '', undefined]) expect(canBeOpen(rehearsal('1'), orchestra)).toBe(false);
		expect(canBeOpen(rehearsal('1'), 'EO', [])).toBe(false);
	});

	it('are rehearsals to come with a fixed time', () => {
		for (const change of [{ past: true }, { tentative: true }, { allDay: true }, { type: 'konzert' }, { type: 'generalprobe' }] as Partial<ShownEvent>[]) expect(canBeOpen(rehearsal('1', change), 'EO')).toBe(false);
	});

	it('show day, place and planned pieces once opened, and nothing else', async () => {
		const events = [rehearsal('2'), rehearsal('1')];
		expect(await openRehearsals(library(events), planned)).toEqual([]);
		await setOpen('2', true, all);
		await setOpen('1', true, all);
		expect(await openRehearsals(library(events), planned)).toEqual([
			{ id: '1', start: events[1].start, end: events[1].end, location: 'Aula', orchestras: ['EO'], pieces: [{ title: 'Morgenstimmung', composer: 'Edvard Grieg' }, { title: 'Zugabe' }] },
			{ id: '2', start: events[0].start, end: events[0].end, location: 'Aula', orchestras: ['EO'], pieces: [] }
		]);
		await setOpen('1', false, all);
		expect(await openState(events[1], 'EO')).toEqual({ open: false });
		expect(await openRehearsals(library(events), planned)).toHaveLength(1);
	});

	it('leave the website by themselves when young players join or the date is in question', async () => {
		await setOpen('1', true, all);
		expect(await openRehearsals(library([rehearsal('1', { orchestra: 'EO, A' })]), planned)).toEqual([]);
		expect(await openRehearsals(library([rehearsal('1', { tentative: true })]), planned)).toEqual([]);
	});

	it('are forgotten once they are over', async () => {
		await setOpen('1', true, all);
		await setOpen('2', true, new Set(['2']));
		expect((await openRehearsals(library([rehearsal('1'), rehearsal('2')]), planned)).map(({ id }) => id)).toEqual(['2']);
	});
});
