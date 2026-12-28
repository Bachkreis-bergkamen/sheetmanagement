import { describe, expect, it, vi } from 'vitest';
import type { AlbumPhoto } from '#lib/album/album.ts';
import type { Trip } from '#lib/trips/trips.ts';
import { flagsOf, tripPhotos, tripPictures, turnOf } from './trip-photos.ts';

vi.mock('#lib/config/index.ts', () => ({ config: { locale: 'de-DE' } }));
const album = vi.hoisted(() => ({ viewer: null as object | null, photos: [] as object[] }));
vi.mock('./album.ts', () => ({ albumViewer: async () => album.viewer, albumStore: async () => ({ photos: async () => album.photos }) }));

const photo = (id: string, extra: Partial<AlbumPhoto> = {}) => ({ id, album: 'fahrt:t1', width: 2000, height: 1300, ...extra }) as AlbumPhoto;
const sight = (name: string) => ({ url: `https://upload.wikimedia.org/${name}.jpg`, page: `https://commons.wikimedia.org/wiki/File:${name}.jpg`, title: name });
const stop = (place: string) => ({ place, from: '', until: '' });
const trip = { id: 't1', stops: [stop('Sevilla')], sights: { Sevilla: [sight('Alcazar'), sight('Giralda')] } } as unknown as Trip;

describe('the pictures of a trip', () => {
	it('are our own first, then the sights; the organisers’ choice before all', () => {
		const photos = [photo('p1', { caption: 'Am Fluss', credit: 'Mia' })];
		expect(tripPictures(trip, photos).map((one) => one.title)).toEqual(['Am Fluss', 'Alcazar', 'Giralda']);
		expect(tripPictures(trip, photos)[0]).toMatchObject({ src: '/api/fotos/p1/gross', small: '/api/fotos/p1/klein', credit: 'Mia' });
		expect(tripPictures({ ...trip, cover: sight('Giralda').page }, photos).map((one) => one.title)).toEqual(['Giralda', 'Am Fluss', 'Alcazar']);
		expect(tripPictures(trip, photos, sight('Giralda').page).map((one) => one.title)).toEqual(['Am Fluss', 'Giralda', 'Alcazar']);
		// A choice that's gone changes nothing.
		expect(tripPictures({ ...trip, cover: 'foto:gone' }, photos)[0].title).toBe('Am Fluss');
		expect(tripPictures({ ...trip, noPicture: true }, photos)).toEqual([]);
	});

	it('leave room for the sights in the header’s turn', () => {
		const turn = turnOf(tripPictures(trip, Array.from({ length: 30 }, (_, i) => photo(`p${i}`))));
		expect(turn).toHaveLength(8);
		expect(turn.at(-1)?.title).toBe('Giralda');
	});

	it('are ours only for those who may open the album, wide ones first', async () => {
		album.photos = [photo('tall', { width: 900, height: 1600 }), photo('wide'), photo('other', { album: 'termin:x' })];
		album.viewer = null;
		expect((await tripPhotos({} as App.Locals)).size).toBe(0);
		album.viewer = { email: 'mia@x.org' };
		const found = await tripPhotos({} as App.Locals);
		expect([...found.keys()]).toEqual(['t1']);
		expect(found.get('t1')?.map((one) => one.id)).toEqual(['wide', 'tall']);
	});

	it('come with each country’s flag once', () => {
		const at = (countryCode: string, country: string) => ({ lat: 0, lon: 0, countryCode, country });
		const tour = { stops: [stop('Rom'), stop('Wien'), stop('Florenz'), stop('Nirgendwo')], places: { Rom: at('IT', 'Italien'), Wien: at('AT', 'Österreich'), Florenz: at('IT', 'Italien'), Nirgendwo: null }, flags: { IT: 'data:it', AT: 'data:at' } };
		expect(flagsOf(tour).map((flag) => flag.name)).toEqual(['Italien', 'Österreich']);
		expect(flagsOf({ stops: [stop('Rom')] })).toEqual([]);
	});
});
