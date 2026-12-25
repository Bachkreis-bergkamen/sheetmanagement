import { expect, it } from 'vitest';
import { describeStore } from '#lib/testing/stores.ts';
import { MAX_WAITING, MemoryStoryStore, SqlStoryStore } from './stories-store.ts';

const story = (id: string, year = 1987, more = {}) => ({ id, year, text: 'Der Bus blieb stehen.', name: 'Uwe', photo: null, sentAt: `2027-01-01T10:00:0${id.length}.000Z`, ...more });

describeStore('stories', { sql: (db) => new SqlStoryStore(db), memory: () => new MemoryStoryStore() }, (make) => {
	it('wait until approved, with the corrected words, and are listed by year', async () => {
		const store = make();
		await store.add(story('a'));
		await store.add(story('b', 1972, { photo: { width: 1600, height: 1000, bytes: 500 } }));
		expect((await store.list('waiting')).map(({ id }) => id)).toEqual(['b', 'a']);
		expect(await store.waitingCount()).toBe(2);
		expect(await store.approve('a', { year: 1971, text: 'Der Bus blieb liegen.', name: '' }, '2027-01-02')).toBe(true);
		// Corrected again later: on the website since the first time.
		await store.approve('a', { year: 1973, text: 'Der Bus blieb liegen.', name: '' }, '2027-01-05');
		expect(await store.list('approved')).toEqual([{ ...story('a', 1973), text: 'Der Bus blieb liegen.', name: '', approvedAt: '2027-01-02' }]);
		expect((await store.list()).map(({ id }) => id)).toEqual(['b', 'a']);
		expect(await store.approve('weg', { year: 1971, text: 'x', name: '' }, '2027-01-02')).toBe(false);
	});

	it('lose their picture, or go altogether', async () => {
		const store = make();
		await store.add(story('a', 1972, { photo: { width: 1600, height: 1000, bytes: 500 } }));
		expect((await store.get('a'))?.photo).toEqual({ width: 1600, height: 1000, bytes: 500 });
		expect(await store.photoBytes()).toBe(500);
		await store.dropPhoto('a');
		expect((await store.get('a'))?.photo).toBeNull();
		await store.remove('a');
		expect(await store.get('a')).toBeNull();
		expect(await store.photoBytes()).toBe(0);
	});

	it('takes no more than someone can look through', async () => {
		const store = make();
		for (let i = 0; i < MAX_WAITING; i++) expect(await store.add(story(`s${i}`))).toBe(true);
		expect(await store.add(story('zuviel'))).toBe(false);
		await store.remove('s0');
		expect(await store.add(story('passt'))).toBe(true);
	});
});
