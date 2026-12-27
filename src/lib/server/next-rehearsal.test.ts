import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Member } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import type { Library } from './library.ts';

/** "Für die Probe am Donnerstag" in the Übebereich: which rehearsal, and which pieces of it. */

const date = { long: 'Donnerstag, 31. Dezember 2026', time: '', day: '31', month: 'Dez.' };
const event = (id: string, type: string, more = {}) => ({ id, type, past: false, daysUntil: 4, start: '2026-12-31', allDay: true, displayTitle: id, concertId: 'konzert', date, ...more });
const state = { asked: ['probe'], items: [] as { title: string; pieceId?: string }[], note: undefined as string | undefined };
vi.mock('cloudflare:workers', () => ({ env: {} }));
vi.mock('./library.ts', () => ({ orchestraOf: () => undefined, askedDates: async () => (one: { id: string }) => state.asked.includes(one.id) }));
vi.mock('./my-concerts.ts', () => ({ lastNoteFor: () => ({ date: '', practise: 'Takt 82 langsam', next: '' }) }));
vi.mock('./my-parts-page/rehearsal.ts', () => ({ rehearsalOf: async (_: unknown, id: string | null) => (id ? { id, concertId: 'konzert', items: state.items, note: state.note } : null) }));
vi.mock('./practice-list.ts', () => ({ listedPieces: (_: unknown, ids: string[]) => ids.map((id) => ({ id, title: id, part: null, href: `/stuecke/${id}` })) }));
vi.mock('./repertoire.ts', () => ({ getRehearsalNotes: async () => ({ byEvent: new Map() }) }));

const { nextRehearsalPieces } = await import('./next-rehearsal.ts');
const events = [event('alt', 'probe', { past: true }), event('konzert', 'konzert'), event('fremd', 'probe'), event('probe', 'probe')];
const find = (listed: string[] = []) => nextRehearsalPieces({ schedule: { ok: true, events } } as unknown as Library, {} as App.Locals, { instrument: 'Geige' } as Member, listed, config);

beforeEach(() => Object.assign(state, { asked: ['alt', 'konzert', 'probe'], items: [{ title: 'Egmont', pieceId: 'egmont' }, { title: 'Zugabe' }], note: undefined }));

describe('nextRehearsalPieces', () => {
	it('takes the member’s own next rehearsal, with the pieces the archive has', async () => {
		expect(await find(['egmont'])).toMatchObject({ day: 'Donnerstag', planned: true, href: '/meine-noten?probe=probe', practise: 'Takt 82 langsam', more: 0, pieces: [{ id: 'egmont', listed: true }] });
	});

	it('says when it is the whole programme, and shows no more than fit', async () => {
		Object.assign(state, { note: 'Ganzes Programm', items: Array.from({ length: 9 }, (_, i) => ({ title: `${i}`, pieceId: `${i}` })) });
		const found = await find();
		expect(found).toMatchObject({ planned: false, more: 3 });
		expect(found?.pieces).toHaveLength(6);
	});

	it('shows nothing without a rehearsal ahead, or without pieces', async () => {
		state.items = [];
		expect(await find()).toBeNull();
		state.asked = [];
		expect(await find()).toBeNull();
	});
});
