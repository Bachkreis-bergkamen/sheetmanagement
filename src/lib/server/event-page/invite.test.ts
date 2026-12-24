import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShownEvent } from '#lib/events/schedule.ts';
import type { Library, LibraryConcert } from '../library.ts';
import { memoryStore } from '../db/memory.ts';

let store = memoryStore();
vi.mock('../db/index.ts', () => ({ getStore: () => store }));
vi.mock('../env.ts', () => ({ orchestra: () => ({ cover: { field: '#f3c50b', ink: '#0b0b0a' }, colours: { dark: '#e6b422' } }) }));

const { eventInvite } = await import('./invite.ts');
const { setPublished } = await import('../public-concerts.ts');

const event = { id: 'k', type: 'konzert', past: false, tentative: false, start: '2027-01-18T18:00:00+01:00', end: '2027-01-18T20:00:00+01:00', allDay: false, displayTitle: 'Winterkonzert', location: 'Aula', date: { long: 'Montag, 18. Januar 2027', time: '18:00 – 20:00' } } as ShownEvent;
const concert = { id: 'k', title: 'Winterkonzert', event, orchestras: ['EO'], partners: [], program: [{ title: 'Air' }], sharedWith: [] } as unknown as LibraryConcert;
const library = { today: '2026-12-24', piecesById: new Map(), concertsById: new Map([['k', concert]]) } as unknown as Library;

beforeEach(() => {
	store = memoryStore();
});

describe('eventInvite', () => {
	it('is offered once an organiser published the concert', async () => {
		expect(await eventInvite(event, library)).toBeNull();
		await setPublished('k', true);
		expect((await eventInvite(event, library))?.invitation).toMatchObject({ title: 'Winterkonzert', day: '18. Januar 2027', place: 'Aula', pieces: [{ title: 'Air' }] });
	});

	it('never for a rehearsal, a past concert or one still in question', async () => {
		await setPublished('k', true);
		for (const change of [{ type: 'probe' }, { past: true }, { tentative: true }] as Partial<ShownEvent>[]) expect(await eventInvite({ ...event, ...change }, library)).toBeNull();
	});
});
