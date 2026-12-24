import { describe, expect, it, vi } from 'vitest';
import type { Trip } from '#lib/trips/trips.ts';
import { memoryStore } from './db/memory.ts';
import type { PublicConcert, PublicFeed } from './public-concerts.ts';

/** Published trips (#334): only what an organiser released, and never where young players will be unless they said so. */
const store = memoryStore();
vi.mock('./db/index.ts', () => ({ getStore: () => store }));

const { nameTrips, publicTripFeed, publishedTrips, readTripDetails, setPublicTrip } = await import('./public-trips.ts');

const trip = (fields: Partial<Trip>): Trip => ({
	id: 't1',
	slug: 'italienreise-2027',
	title: 'Italienreise',
	kind: 'konzertfahrt',
	firstDay: '2027-05-01',
	lastDay: '2027-05-05',
	orchestras: ['EO'],
	organisers: ['tim@example.org'],
	stops: [{ place: 'Florenz', from: '2027-05-01', until: '2027-05-05' }],
	places: { Florenz: { lat: 43.76956, lon: 11.25581, address: 'Via Beispiel 1' } },
	note: 'Treffpunkt nur für uns',
	lists: [],
	questions: [],
	eventIds: ['florenz', 'geheim'],
	createdBy: 'tim@example.org',
	createdAt: '2026-12-01T10:00:00Z',
	...fields
});
const concert = (id: string, date: string): PublicConcert => ({ id, slug: `${id}-2027`, title: id, date, dateText: date, orchestras: ['EO'], partners: [], program: [] });
const feed = (): PublicFeed => ({ upcoming: [concert('florenz', '2027-05-02'), concert('zuhause', '2027-06-01')], past: [] });
const show = (trips: Trip[], details = {}, today = '2027-01-01') => publicTripFeed(trips, new Map(trips.map((one) => [one.id, details])), feed(), today, 'de-DE');

describe('the feed', () => {
	it('holds nothing that is not published', () => {
		expect(publicTripFeed([trip({})], new Map(), feed(), '2027-01-01', 'de-DE')).toEqual({ upcoming: [], past: [] });
	});

	it('shows the trip with its published concerts, and nothing internal', () => {
		const [shown] = show([trip({})], { text: { de: 'Fünf Tage.' } }).upcoming;
		expect(shown).toEqual({
			id: 't1',
			slug: 'italienreise-2027',
			title: 'Italienreise',
			kind: 'konzertfahrt',
			firstDay: '2027-05-01',
			lastDay: '2027-05-05',
			dateText: expect.stringContaining('Mai 2027'),
			orchestras: ['EO'],
			text: { de: 'Fünf Tage.' },
			concerts: [{ id: 'florenz', slug: 'florenz-2027', title: 'florenz', date: '2027-05-02' }]
		});
	});

	it('names the places only when chosen, with a rough position and no address', () => {
		expect(JSON.stringify(show([trip({})]))).not.toContain('Florenz');
		const [shown] = show([trip({})], { places: true }).upcoming;
		expect(shown.stops).toEqual([{ place: 'Florenz', from: '2027-05-01', until: '2027-05-05', lat: 43.77, lon: 11.26 }]);
	});

	it('keeps a trip under way with the upcoming ones, and sorts the past newest first', () => {
		const trips = [trip({ id: 'a', firstDay: '2025-05-01', lastDay: '2025-05-02' }), trip({ id: 'b', firstDay: '2026-05-01', lastDay: '2026-05-02' }), trip({ id: 'now' })];
		const shown = show(trips, {}, '2027-05-05');
		expect(shown.upcoming.map((one) => one.id)).toEqual(['now']);
		expect(shown.past.map((one) => one.id)).toEqual(['b', 'a']);
	});

	it('never lists the dates of a Probenfahrt', () => {
		expect(show([trip({ kind: 'probenfahrt' })]).upcoming[0].concerts).toEqual([]);
	});
});

describe('the concerts', () => {
	it('name their trip once it is published', () => {
		const concerts = feed();
		nameTrips(concerts, [trip({})], new Map());
		expect(concerts.upcoming[0].trip).toBeUndefined();
		nameTrips(concerts, [trip({})], new Map([['t1', {}]]));
		expect(concerts.upcoming.map((one) => one.trip)).toEqual([{ slug: 'italienreise-2027', title: 'Italienreise' }, undefined]);
	});
});

describe('publishing', () => {
	it('keeps what the form says, and forgets it when withdrawn', async () => {
		const form = new FormData();
		form.set('textDe', ' Fünf Tage. ');
		form.set('textEn', '');
		await setPublicTrip('t1', readTripDetails(form));
		expect((await publishedTrips()).get('t1')).toEqual({ text: { de: 'Fünf Tage.' } });
		form.set('places', 'on');
		expect(readTripDetails(form).places).toBe(true);
		await setPublicTrip('t1', null);
		expect((await publishedTrips()).size).toBe(0);
	});
});
