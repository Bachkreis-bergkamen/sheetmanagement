import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlbumPhoto } from '#lib/album/album.ts';

/** "Wie war's?" (#617): who is asked, and about which date. */

const state = {
	viewer: { email: 'mia@x.org', name: 'Mia', approves: false } as { email: string; name: string; approves: boolean } | null,
	attendanceOn: true,
	ticks: new Map<string, Map<string, { present: boolean }>>(),
	trips: [] as { id: string; title: string; lastDay: string }[],
	participants: [] as { email: string; status: string }[],
	photos: [] as Partial<AlbumPhoto>[]
};
const event = (id: string, type: string, start: string) => ({ id, type, start, allDay: true, past: true, displayTitle: id });
const library = (...events: ReturnType<typeof event>[]) => ({ schedule: { ok: true, events }, concertsById: new Map() }) as unknown as Parameters<typeof albumRecall>[0];

vi.mock('./members.ts', () => ({ today: () => '2026-12-24' }));
vi.mock('./env.ts', async (original) => ({ ...(await original<typeof import('./env.ts')>()), isOn: () => state.attendanceOn, features: () => ({ trips: true, album: true }) }));
vi.mock('./album.ts', () => ({ albumViewer: async () => state.viewer, albumStore: async () => ({ photos: async () => state.photos }), albumLink: async () => ({ href: '/fotos/termin/alt', photos: 3 }) }));
vi.mock('./trips.ts', () => ({ tripStore: () => ({ list: async () => state.trips, participants: async () => state.participants }) }));
vi.mock('./repertoire.ts', () => ({ getAccessList: async () => ({ membersByEmail: new Map([['mia@x.org', { email: 'mia@x.org' }]]) }), getAttendance: async () => ({ byEvent: state.ticks }) }));

const { albumRecall, rememberedConcert } = await import('./start-memories.ts');
const locals = {} as App.Locals;
const yes = { Weihnachtskonzert: 'yes' as const };
const concert = event('Weihnachtskonzert', 'konzert', '2026-12-20');

beforeEach(() => {
	Object.assign(state, { viewer: { email: 'mia@x.org', name: 'Mia', approves: false }, attendanceOn: true, ticks: new Map(), trips: [], participants: [], photos: [] });
});

describe('albumRecall', () => {
	it('asks who said yes, and leads to the concert’s album', async () => {
		expect(await albumRecall(library(concert), locals, yes)).toEqual({ album: 'termin:Weihnachtskonzert', title: 'Weihnachtskonzert', href: '/fotos/termin/Weihnachtskonzert', photos: [] });
	});

	it('asks nobody who didn’t play', async () => {
		expect(await albumRecall(library(concert), locals, {})).toBeNull();
		expect(await albumRecall(library(concert), locals, { Weihnachtskonzert: 'no' })).toBeNull();
	});

	it('goes by the attendance list where one was taken', async () => {
		state.ticks.set('Weihnachtskonzert', new Map([['mia@x.org', { present: false }]]));
		expect(await albumRecall(library(concert), locals, yes)).toBeNull();
		state.ticks.set('Weihnachtskonzert', new Map([['mia@x.org', { present: true }]]));
		expect(await albumRecall(library(concert), locals, {})).not.toBeNull();
	});

	it('leaves out rehearsals and concerts more than two weeks ago', async () => {
		const old = event('Weihnachtskonzert', 'konzert', '2026-12-09');
		const rehearsal = event('Weihnachtskonzert', 'probe', '2026-12-20');
		expect(await albumRecall(library(old, rehearsal), locals, yes)).toBeNull();
	});

	it('asks those signed up for a trip that just ended, not those on its waiting list', async () => {
		state.trips = [{ id: 't1', title: 'Emden', lastDay: '2026-12-22' }];
		state.participants = [{ email: 'mia@x.org', status: 'warteliste' }];
		expect(await albumRecall(library(), locals, null)).toBeNull();
		state.participants = [{ email: 'mia@x.org', status: 'angemeldet' }];
		expect(await albumRecall(library(concert), locals, yes)).toMatchObject({ title: 'Emden', href: '/fotos/fahrt/t1' });
	});

	it('shows the four newest photos', async () => {
		state.photos = [1, 2, 3, 4, 5].map((n) => ({ id: `p${n}`, createdAt: `2026-12-2${n}` }));
		expect((await albumRecall(library(concert), locals, yes))?.photos.map((photo) => photo.id)).toEqual(['p5', 'p4', 'p3', 'p2']);
	});

	it('shows nothing to someone who may not see the album', async () => {
		state.viewer = null;
		expect(await albumRecall(library(concert), locals, yes)).toBeNull();
	});
});

describe('rememberedConcert', () => {
	it('leads to the past concert of this day and its photos', async () => {
		const past = { id: 'alt', title: 'Frühjahrskonzert', date: { year: 2006 }, dateKey: '2006-12-24' };
		const concerts = { today: '2026-12-24', concerts: [past] } as unknown as Parameters<typeof rememberedConcert>[0];
		expect(await rememberedConcert(concerts, locals)).toEqual({ title: 'Frühjahrskonzert', years: 20, href: '/kalender/alt', photos: { href: '/fotos/termin/alt', count: 3 } });
	});
});
