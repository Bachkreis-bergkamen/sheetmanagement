import { describe, expect, it, vi } from 'vitest';
import { allPictures, capitalOf, findPictures, isWikimediaImage, openers, pictureKey, pictureQueries, plain, score, shownPictures, sightsQuery, smaller, type Candidate } from './trip-picture.ts';

vi.mock('#lib/config/index.ts', () => ({ config: { locale: 'de-DE' } }));

const sight = (extra: Partial<Candidate> = {}): Candidate => ({ title: 'Dom', file: 'Dom.jpg', links: 80, km: 0.5, town: false, sight: false, ...extra });
const photo = { width: 4000, height: 2600, categories: '' };

/** Wikidata and Commons as far as the lookup asks them, around Köln. */
function wikimedia() {
	return vi.fn(async (url: string) => {
		const reply = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
		const row = (title: string, file: string, links: number, km: number, town = false) => ({
			item: { value: `http://www.wikidata.org/entity/${title}` },
			itemLabel: { value: title },
			image: { value: `http://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}` },
			links: { value: String(links) },
			dist: { value: String(km) },
			town: { value: String(town) }
		});
		if (url.startsWith('https://query.wikidata.org/')) {
			return reply({
				results: {
					bindings: [
						row('Köln', 'Köln Luftbild.jpg', 200, 1, true),
						row('Kamen', 'Kamen Markt.jpg', 60, 4.5, true),
						row('Kölner Dom', 'Kölner Dom von Osten.jpg', 86, 0.6),
						row('Kölner Dom', 'Kölner Dom von Osten.jpg', 86, 0.6),
						row('Lanxess Arena', 'Arena.jpg', 31, 2),
						row('Wappen', 'Wappen.svg', 90, 1)
					]
				}
			});
		}
		const info = (title: string, width: number, height: number, categories = '') => ({
			title: `File:${title}`,
			imageinfo: [
				{
					thumburl: `https://thumb.wikimedia.org/wikipedia/commons/thumb/x/xy/${encodeURIComponent(title)}/1920px-${encodeURIComponent(title)}?utm_source=commons.wikimedia.org`,
					descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title)}`,
					width,
					height,
					extmetadata: { Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Jane">Jane &amp; Co</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, Categories: { value: categories } }
				}
			]
		});
		return reply({
			query: {
				pages: [
					info('Köln Luftbild.jpg', 5000, 3000, 'Aerial photographs of Cologne'),
					info('Kamen Markt.jpg', 4000, 2600, 'Quality images'),
					info('Kölner Dom von Osten.jpg', 4589, 7220),
					info('Arena.jpg', 783, 430)
				]
			}
		});
	});
}

describe('the picture of a trip’s place', () => {
	it('looks for a picture of each place, the organisers’ words instead of the first, none when switched off', () => {
		const stop = (place: string) => ({ place, from: '', until: '' });
		const stops = [stop('Peking'), stop('Xi’an'), stop('Shanghai'), stop('Peking')];
		expect(pictureQueries({ stops })).toEqual(['Peking', 'Xi’an', 'Shanghai']);
		expect(pictureQueries({ stops, pictureSearch: 'Verbotene Stadt' })).toEqual(['Verbotene Stadt', 'Xi’an', 'Shanghai', 'Peking']);
		expect(pictureQueries({ stops, noPicture: true })).toEqual([]);
		expect(pictureQueries({ stops: [] })).toEqual([]);
	});

	it('shows the pictures found in the order of the places, the same one once', () => {
		const picture = (url: string) => ({ url, page: url, title: url });
		const stops = ['Peking', 'Xi’an', 'Shanghai', 'Suzhou'].map((place) => ({ place, from: '', until: '' }));
		const shown = shownPictures({ stops, pictures: { Peking: picture('a'), 'Xi’an': null, Shanghai: picture('b'), Suzhou: picture('b') } });
		expect(shown.map(({ place, picture: one }) => [place, one.url])).toEqual([
			['Peking', 'a'],
			['Shanghai', 'b']
		]);
	});

	it('shows the first sight of each place before anyone’s second, and the organisers’ choice before all', () => {
		const picture = (url: string) => ({ url, page: `page-${url}`, title: url });
		const stops = ['Rom', 'Florenz'].map((place) => ({ place, from: '', until: '' }));
		const trip = { stops, sights: { Rom: [picture('a'), picture('b')], Florenz: [picture('c'), picture('a'), picture('d')] }, pictures: { Rom: picture('old') } };
		expect(allPictures(trip).map((one) => one.picture.url)).toEqual(['a', 'c', 'b', 'd']);
		expect(allPictures({ ...trip, cover: 'page-d' }).map((one) => one.picture.url)).toEqual(['d', 'a', 'c', 'b']);
		expect(allPictures({ ...trip, noPicture: true })).toEqual([]);
		// Another picture has another address, so no browser shows the old one.
		expect(pictureKey(picture('a'))).not.toBe(pictureKey(picture('b')));
	});

	it('opens each trip to a town with another sight, then with the one used least', () => {
		const sight = (name: string) => ({ url: name, page: `page-${name}`, title: name });
		const to = (id: string, firstDay: string, extra = {}) => ({ id, firstDay, stops: [{ place: 'Sevilla', from: '', until: '' }], sights: { Sevilla: [sight('a'), sight('b'), sight('c')] }, ...extra });
		const trips = [to('t27', '2027-02-06'), to('t23', '2023-05-15'), to('t24', '2024-09-30')];
		expect(Object.fromEntries(openers(trips))).toEqual({ t23: 'page-a', t24: 'page-b', t27: 'page-c' });
		// Whatever order they are read in.
		expect(openers([...trips].reverse())).toEqual(openers(trips));
		// The organisers' choice is taken for the earlier ones, too.
		expect(Object.fromEntries(openers([...trips, to('t30', '2030-01-01', { cover: 'page-a' })]))).toEqual({ t30: 'page-a', t23: 'page-b', t24: 'page-c', t27: 'page-a' });
		// All used: the one longest not seen, even where the trip's own order starts with the last one.
		const c = { sights: { Sevilla: [sight('c'), sight('a'), sight('b')] } };
		expect(openers([...trips, to('t28', '2028-02-06', c)]).get('t28')).toBe('page-a');
		expect(openers([to('none', '2020-01-01', { noPicture: true })]).size).toBe(0);
	});

	it('looks for a country’s sights in its capital', async () => {
		const answer = (loc?: string) => vi.fn(async (_url: string) => new Response(JSON.stringify({ results: { bindings: loc ? [{ loc: { value: loc } }] : [] } })));
		const fetcher = answer('Point(-0.1275 51.507222222)');
		expect(await capitalOf('Q21', fetcher)).toEqual({ lat: 51.507222222, lon: -0.1275 });
		expect(new URL(fetcher.mock.calls[0][0]).searchParams.get('query')).toContain('wd:Q21 wdt:P36');
		expect(await capitalOf('Q21', answer())).toBeNull();
		expect(await capitalOf('Q21 }', fetcher)).toBeNull();
	});

	it('asks Wikidata for things with a photo around the place, the most-linked first, no stations', () => {
		const query = sightsQuery(50.94, 6.96);
		expect(query).toContain('Point(6.96 50.94)');
		expect(query).toContain('ORDER BY DESC(?links)');
		expect(query).toContain('wd:Q55488');
	});

	it('weighs fame and nearness, a wide and quality photo, never one from above', () => {
		const base = score(sight(), photo)!;
		expect(score(sight({ links: 10 }), photo)!).toBeLessThan(base);
		expect(score(sight({ km: 4 }), photo)!).toBeLessThan(base);
		expect(score(sight({ sight: true }), photo)!).toBeGreaterThan(base);
		expect(score(sight({ title: 'Estadio Benito Villamarín' }), photo)).toBeNull();
		expect(score(sight(), { ...photo, categories: 'Quality images of Cologne' })!).toBeGreaterThan(base);
		expect(score(sight(), { ...photo, categories: 'Aerial photographs of Cologne' })!).toBeLessThan(base - 1);
		expect(score(sight(), { width: 2600, height: 4000, categories: '' })!).toBeLessThan(base);
		// Not usable: small, a drawing, very tall, a station, no photo at all.
		expect(score(sight(), { width: 900, height: 600, categories: '' })).toBeNull();
		expect(score(sight({ file: 'Wappen.svg' }), photo)).toBeNull();
		expect(score(sight(), { width: 1500, height: 3000, categories: '' })).toBeNull();
		expect(score(sight({ title: 'Köln Hauptbahnhof' }), photo)).toBeNull();
		expect(score(sight(), undefined)).toBeNull();
	});

	it('picks the best-known sights with a good photo, each once, with the credit Commons asks for', async () => {
		const fetcher = wikimedia();
		const [picture, ...others] = await findPictures({ lat: 50.94, lon: 6.96 }, fetcher);
		expect(picture).toEqual({
			url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/x/xy/K%C3%B6lner%20Dom%20von%20Osten.jpg/1920px-K%C3%B6lner%20Dom%20von%20Osten.jpg',
			page: 'https://commons.wikimedia.org/wiki/File:K%C3%B6lner%20Dom%20von%20Osten.jpg',
			title: 'Kölner Dom',
			artist: 'Jane & Co',
			license: 'CC BY-SA 4.0',
			tall: true
		});
		expect(others.map((one) => one.title)).toEqual([]);
		// One question to Wikidata, one to Commons for all photos.
		expect(fetcher).toHaveBeenCalledTimes(2);
		expect(decodeURIComponent(String(fetcher.mock.calls[1][0]))).not.toContain('Kamen');
	});

	it('finds nothing when there is nothing, and serves only Commons’ images', async () => {
		const empty = vi.fn(async () => new Response(JSON.stringify({ results: { bindings: [] } })));
		expect(await findPictures({ lat: 0, lon: 0 }, empty)).toEqual([]);
		// No answer isn't "no picture": it's looked up again later.
		await expect(findPictures({ lat: 0, lon: 0 }, vi.fn(async () => new Response('', { status: 429 })))).rejects.toThrow('429');
		expect(plain('<b>A</b>&nbsp;B')).toBe('A B');
		expect(plain('&amp;lt;b&amp;gt; &lt;script&gt;x')).toBe('&lt;b&gt; scriptx');
		expect(plain('<scr<script>ipt>alert(1)')).toBe('iptalert(1)');
		expect([isWikimediaImage('https://upload.wikimedia.org/a.jpg'), isWikimediaImage('https://evil.example/a.jpg'), isWikimediaImage('http://thumb.wikimedia.org/a.jpg'), isWikimediaImage('nonsense')]).toEqual([true, false, false, false]);
		expect(smaller('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1920px-X.jpg')).toBe('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/960px-X.jpg');
		expect(smaller('https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg')).toBe('https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg');
	});
});
