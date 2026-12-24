import { describe, expect, it } from 'vitest';
import { config } from '#lib/config/index.ts';
import type { Catalog } from '#lib/music/catalog.ts';
import { firstRandom, randomSteps } from './random-piece.ts';

const part = (id: string, instrument: string) => ({ id, label: instrument, kind: 'stimme', instruments: [instrument], voices: [{ instrument, numbers: [] }], mimeType: 'application/pdf', status: 'ok', notes: [] });
const catalog = {
	pieces: [
		{ id: 'a', sections: [], parts: [part('a1', 'Geige')] },
		{ id: 'b', sections: [], parts: [part('b1', 'Geige')] },
		{ id: 'c', sections: [], parts: [part('c1', 'Horn')] }
	]
} as unknown as Catalog;
const search = (text: string) => new URLSearchParams(text);

describe('the random mode', () => {
	it("starts with a part of the member's instrument, or of any when asked or without one", () => {
		expect(firstRandom(catalog, 'Geige', config, false)).toMatch(/^\/ueben\/[ab]1\?zufall=\d+$/);
		expect(firstRandom(catalog, 'Geige', config, true)).toMatch(/^\/ueben\/[abc]1\?zufall=\d+&alle$/);
		expect(firstRandom(catalog, '', config, false)).toMatch(/&alle$/);
		expect(firstRandom(catalog, 'Harfe', config, false)).toBeNull();
	});

	it('leads on to each piece and then into a new shuffle', () => {
		const first = new URL(firstRandom(catalog, 'Geige', config, false)!, 'http://app');
		const [here, other] = first.pathname === '/ueben/a1' ? ['a', 'b'] : ['b', 'a'];
		const start = randomSteps(catalog, 'Geige', config, here, first.searchParams)!;
		expect(start).toMatchObject({ all: false, canChoose: true, previous: null, next: `/ueben/${other}1${first.search}` });
		expect(randomSteps(catalog, 'Geige', config, other, first.searchParams)).toMatchObject({ previous: first.pathname + first.search, next: '/ueben/zufall' });
	});

	it('is off without a seed in the address', () => {
		expect(randomSteps(catalog, 'Geige', config, 'a', search(''))).toBeNull();
		expect(randomSteps(catalog, 'Geige', config, 'a', search('zufall=quatsch'))).toBeNull();
	});
});
