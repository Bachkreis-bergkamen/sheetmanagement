import { stringify } from 'devalue';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../env.ts', async (original) => ({ ...(await original<object>()), isOn: () => true }));

const { appPath, compact, decode, formData, PageError, streamedOf } = await import('./pages.ts');

describe('the page tools’ helpers', () => {
	it('reads SvelteKit’s data back as plain JSON', () => {
		expect(decode(stringify({ when: new Date('2027-01-02T03:04:05Z'), who: new Set(['a']), by: new Map([['k', 1]]), none: undefined }))).toEqual({
			when: '2027-01-02T03:04:05.000Z',
			who: ['a'],
			by: [['k', 1]]
		});
	});

	it('puts what a page streams later in its place (#634)', () => {
		// As SvelteKit writes it: a promise is its number, and its answer a line of its own, in any order.
		const later = [Promise.resolve(), Promise.resolve()];
		const reducers = { Promise: (value: unknown) => value instanceof Promise && later.indexOf(value) + 1 };
		const lines = [`{"type":"chunk","id":2,"error":${stringify({ message: 'weg' })}}`, `{"type":"chunk","id":1,"data":${stringify({ name: 'Bach' })}}`, ''];
		expect(decode(stringify({ picture: later[0], other: later[1], title: 'Air' }, reducers), streamedOf(lines))).toEqual({ picture: { name: 'Bach' }, other: '(could not be loaded)', title: 'Air' });
	});

	it('says so instead of failing when the data isn’t devalue’s', () => {
		expect(decode('{not json')).toMatch(/^\(data the app can’t show here: /);
	});

	it('withholds links that are keys in themselves', () => {
		expect(decode(stringify({ feed: 'https://noten.example/kalender/abc.def.ics', link: '/auth/link/xyz', page: '/kalender/demo-probe-3', note: 'see /fahrten/a' }))).toEqual({
			feed: '(link withheld: the member copies it in the app)',
			link: '(link withheld: the member copies it in the app)',
			page: '/kalender/demo-probe-3',
			note: 'see /fahrten/a'
		});
	});

	it('writes a value met twice both times', () => {
		const roles = ['musiker'];
		expect(decode(stringify({ a: { roles }, b: { roles } }))).toEqual({ a: { roles: ['musiker'] }, b: { roles: ['musiker'] } });
	});

	it('cuts what an assistant can’t take in, and says so', () => {
		expect(compact({ a: 1 })).toEqual({ value: { a: 1 }, cut: false });
		const big = compact({ list: Array.from({ length: 5000 }, (_, i) => ({ i, text: 'x'.repeat(50) })) }, 20_000);
		expect(big.cut).toBe(true);
		expect(JSON.stringify(big.value).length).toBeLessThanOrEqual(20_000);
		expect((big.value as { list: unknown[] }).list.at(-1)).toMatch(/more$/);
	});

	it('sends fields as the browser does', () => {
		const form = formData({ name: 'Anna', count: 2, ok: true, off: false, none: null, who: ['a', 'b'] });
		expect([...form.entries()]).toEqual([
			['name', 'Anna'],
			['count', '2'],
			['ok', 'on'],
			['who', 'a'],
			['who', 'b']
		]);
	});

	it('takes only paths inside the app that apps may open', () => {
		expect(appPath('/fahrten/a?x=1#top', 'https://noten.example').href).toBe('https://noten.example/fahrten/a?x=1');
		for (const bad of ['fahrten', '//evil.example/x', '/\\evil', '/api/v1/read_page', '/fahrten/__data.json', '/oauth/authorize']) {
			expect(() => appPath(bad, 'https://noten.example')).toThrow(PageError);
		}
	});
});
