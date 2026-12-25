import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Trip } from '#lib/trips/trips.ts';
import { problemsOf } from '#lib/testing/openapi.ts';
import { MemoryAlbumStore } from './album-store.ts';
import { formData } from '#lib/testing/form.ts';
import { MemoryStoryStore } from './stories-store.ts';
import { memoryStore } from './db/memory.ts';

/**
 * The public feeds answer as docs/openapi.yaml says, with every field filled in. The orchestra's
 * website builds its types and its tests from that file: when a field is meant to go or to be
 * renamed, change the website first, then the file.
 */

const store = memoryStore();
const stories = new MemoryStoryStore();
const album = new MemoryAlbumStore();
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./env.ts', () => ({ orchestra: () => ({ name: 'Musterorchester' }), isOn: () => true, features: () => ({ trips: true }), appEnv: () => ({}), isDemo: () => false }));
vi.mock('./stories.ts', () => ({ publicStories: () => stories.list('approved') }));
vi.mock('./album.ts', () => ({ albumStore: async () => album }));

const guest = { shortName: 'KCH', name: 'Kammerchor', kind: 'Chor', conductor: 'Kim Beispiel', website: 'https://kch.example.org', logo: 'https://kch.example.org/logo.png' };
const concert = (id: string, date: string, more = {}) => {
	const event = { id, type: 'konzert', displayTitle: id, start: `${date}T17:00:00`, end: `${date}T19:00:00`, allDay: false, past: false, location: 'Aula', date: { long: date } };
	return { id, title: id, dateKey: date, label: { long: date }, orchestras: ['EO'], partners: [guest], program: [{ title: 'Egmont', pieceId: 'egmont', orchestra: 'EO, KCH' }], event, ...more };
};
const concerts = [concert('herbst', '2099-11-15'), concert('gast', '2099-12-01', { organizer: guest, program: [{ title: 'Egmont' }, { title: 'Bolero' }] }), concert('damals', '2020-11-15')];
const library = {
	today: '2099-01-01',
	concerts,
	concertsById: new Map(concerts.map((one) => [one.id, one])),
	piecesById: new Map([['egmont', { id: 'egmont', title: 'Egmont', composer: 'Ludwig van Beethoven', sheet: { facts: 'Von 1810, siehe https://example.org/egmont\n\nQuelle: https://example.org/egmont' } }]]),
	schedule: { ok: true, events: [] as object[], byId: new Map(concerts.map((one) => [one.id, one.event])) }
};
const rehearsal = { id: 'probe', type: 'probe', past: false, tentative: false, allDay: false, start: '2099-01-11T19:00:00+01:00', end: '2099-01-11T21:00:00+01:00', location: 'Aula', orchestra: 'EO', rehearsalIds: [] };
library.schedule.events.push(rehearsal);
vi.mock('./repertoire.ts', () => ({ getRehearsalPlan: async () => ({ byEvent: new Map([['probe', [{ pieceName: 'Egmont' }]]]) }) }));
vi.mock('./library.ts', () => ({
	orchestraOf: (_library: unknown, event: { orchestra?: string }) => event.orchestra,
	namedItem: () => ({ title: 'Egmont', pieceId: 'egmont' }),
	getLibrary: async () => library, isPastConcert: (one: { dateKey: string }, today: string) => one.dateKey < today
}));

const trip: Trip = {
	id: 't1',
	slug: 'italienreise',
	title: 'Italienreise',
	kind: 'konzertfahrt',
	firstDay: '2099-11-14',
	lastDay: '2099-11-16',
	orchestras: ['EO'],
	organisers: [],
	stops: [{ place: 'Florenz', from: '2099-11-14', until: '2099-11-16' }],
	places: { Florenz: { lat: 43.7, lon: 11.2 } },
	note: 'Nur für uns',
	lists: [],
	questions: [],
	eventIds: ['herbst'],
	createdBy: 'tim@example.org',
	createdAt: '2026-12-01T10:00:00Z'
};
vi.mock('./trips.ts', () => ({ tripStore: () => ({ list: async () => [trip] }) }));

const { setPublished, setPublicDetails } = await import('./public-concerts.ts');
const { setPublicTrip } = await import('./public-trips.ts');
const { setOpen } = await import('./open-rehearsals.ts');
const { saveWanted } = await import('./website-wanted.ts');
const { saveOutline, saveText } = await import('./website-texts.ts');
const { saveProject } = await import('./donation-project.ts');
const { placePhoto } = await import('./website-photos.ts');

/** What a feed's handler answers. */
async function answer(module: Promise<{ GET: unknown }>, path: string, params = {}) {
	const { GET } = await module;
	const response = await (GET as (event: object) => Promise<Response>)({ url: new URL(`https://noten.example.org${path}`), params });
	expect(response.status).toBe(200);
	return response.json();
}

const both = { de: 'Schön', en: 'Nice' };
beforeAll(async () => {
	for (const { id } of concerts) await setPublished(id, true);
	await setPublicDetails('herbst', { text: both, ticketUrl: 'https://tickets.example.org', ticketNote: both, pieceTexts: true });
	await store.saveTicketSale({
		concertId: 'herbst',
		seating: 'free',
		capacity: 30,
		prices: [{ type: 'voll', label: 'Erwachsene', cents: 1000 }],
		onlineFee: { percent: 2, cents: 25 },
		onlineUntil: '2099-11-15T12:00:00.000Z',
		open: true
	});
	await setPublicTrip('t1', { text: both, places: true });
	await saveWanted(['EO:Viola']);
	await setOpen('probe', true, new Set(['probe']));
});

describe('what the website reads is as docs/openapi.yaml says', () => {
	it('concerts', async () => {
		const feed = await answer(import('../../routes/api/konzerte/+server.ts'), '/api/konzerte');
		expect(problemsOf('ConcertFeed', feed)).toEqual([]);
		expect(feed.upcoming[0]).toMatchObject({ tickets: true, trip: { slug: 'italienreise' }, text: both, ticketNote: both, program: [{ about: { paragraphs: [expect.anything()] } }] });
		expect(feed.upcoming[1].organizer.name).toBe('Kammerchor');
		// Two pieces to choose from: the audience is asked for its favourite.
		expect(feed.upcoming[1].voting).toEqual({ from: '2099-12-01T17:00', until: '2099-12-02' });
		expect(feed.past).toHaveLength(1);
	});

	it('trips', async () => {
		const feed = await answer(import('../../routes/api/fahrten/+server.ts'), '/api/fahrten');
		expect(problemsOf('TripFeed', feed)).toEqual([]);
		expect(feed.upcoming[0]).toMatchObject({ text: both, stops: [{ lat: 43.7 }], concerts: [{ id: 'herbst' }] });
	});

	it('open seats', async () => {
		const feed = await answer(import('../../routes/api/gesucht/+server.ts'), '/api/gesucht');
		expect(problemsOf('OpenSeats', feed)).toEqual([]);
		expect(feed.wanted).toHaveLength(1);
	});

	it('open rehearsals', async () => {
		const feed = await answer(import('../../routes/api/offene-proben/+server.ts'), '/api/offene-proben');
		expect(problemsOf('OpenRehearsals', feed)).toEqual([]);
		expect(feed.rehearsals).toMatchObject([{ location: 'Aula', pieces: [{ composer: 'Ludwig van Beethoven' }] }]);
	});

	it('memories', async () => {
		const id = 'story';
		await stories.add({ id, year: 1987, text: 'Der Bus blieb stehen.', name: 'Uwe', photo: { width: 1600, height: 1000, bytes: 9 }, sentAt: '2099-01-01T10:00:00.000Z' });
		await stories.approve(id, { year: 1987, text: 'Der Bus blieb stehen.', name: 'Uwe' }, '2099-01-02T10:00:00.000Z');
		const feed = await answer(import('../../routes/api/geschichten/+server.ts'), '/api/geschichten');
		expect(problemsOf('StoryFeed', feed)).toEqual([]);
		expect(feed.stories).toHaveLength(1);
	});

	it('a ticket sale', async () => {
		const sale = await answer(import('../../routes/api/karten/[concert]/+server.ts'), '/api/karten/herbst', { concert: 'herbst' });
		expect(problemsOf('TicketSale', sale)).toEqual([]);
	});

	it('photos, and the texts and photos put on the website', async () => {
		const ids: string[] = [];
		for (const key of ['termin:herbst', 'fahrt:t1']) {
			const photo = { album: key, kind: 'konzert', title: 'Herbstkonzert', day: '2026-11-14', email: 'mia@example.org', name: 'Mia Beispiel', caption: 'Applaus', width: 1200, height: 800, type: 'image/jpeg', bytes: 10 } as const;
			const { id } = await album.addPhoto(photo);
			await album.approve(id, true, 'mia@example.org', 'Mia Beispiel');
			ids.push(id);
		}
		const feed = await answer(import('../../routes/api/fotos/+server.ts'), '/api/fotos');
		expect(problemsOf('PhotoFeed', feed)).toEqual([]);
		expect(feed.photos).toHaveLength(2);

		const outline = { revision: 'r1', url: 'https://orchester.example', concerts: '/konzerte/', programme: 'https://orchester.example/konzerte/{slug}/programm', pages: [{ id: 'start', title: 'Start', texts: [{ key: 'lead', ...both }], photos: [{ key: 'hero', label: 'Oben' }] }] };
		expect(problemsOf('WebsiteOutline', outline)).toEqual([]);
		await saveOutline(outline);
		await saveText('lead', 'Neu', 'New');
		const project = { shown: 'on', titleDe: 'Bass', titleEn: 'Bass', textDe: 'Für alle.', textEn: 'For all.', goal: '4500', raised: '1200', photo: ids[0] };
		await saveProject(formData(project));
		const donation = await answer(import('../../routes/api/spendenprojekt/+server.ts'), '/api/spendenprojekt');
		expect(problemsOf('DonationProject', donation)).toEqual([]);
		expect(donation.project.photo.id).toBe(ids[0]);

		await placePhoto('hero', ids[0], { de: 'Applaus', en: 'Applause' }, 'top');
		const texts = await answer(import('../../routes/api/website-texte/+server.ts'), '/api/website-texte');
		expect(problemsOf('WebsiteTexts', texts)).toEqual([]);
		expect(texts).toMatchObject({ texts: { lead: { de: 'Neu' } }, photos: { hero: { focus: 'top' } } });
	});

	it('a field the file doesn’t know is a mistake', () => {
		expect(problemsOf('OpenSeats', { version: 1, orchestra: 'X', wanted: [{ orchestra: 'EO', instrument: 'Bratsche', neu: 1 }] })).toEqual([expect.stringContaining('neu')]);
	});
});
