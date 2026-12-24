import { expect, it } from 'vitest';
import { describeStore } from '#lib/testing/stores.ts';
import { LIST_LIMIT, MemoryPracticeListStore, SqlPracticeListStore } from './practice-list-store.ts';

describeStore('practice list', { sql: (db) => new SqlPracticeListStore(db), memory: () => new MemoryPracticeListStore() }, (make) => {
	it('keeps each member their own pieces, the longest on the list first', async () => {
		const store = make();
		await store.set('mia@x.org', 'egmont', true, '2027-01-02');
		await store.set('mia@x.org', 'cancan', true, '2027-01-01');
		await store.set('paul@x.org', 'jesu', true, '2027-01-01');
		expect(await store.of('mia@x.org')).toEqual(['cancan', 'egmont']);
		expect(await store.of('paul@x.org')).toEqual(['jesu']);
		expect(await store.of('lea@x.org')).toEqual([]);
	});

	it('changes nothing when a piece is put on or taken off twice', async () => {
		const store = make();
		await store.set('mia@x.org', 'egmont', true, '2027-01-01');
		await store.set('mia@x.org', 'cancan', true, '2027-01-02');
		await store.set('mia@x.org', 'egmont', true, '2027-01-03');
		expect(await store.of('mia@x.org')).toEqual(['egmont', 'cancan']);
		await store.set('mia@x.org', 'egmont', false);
		await store.set('mia@x.org', 'egmont', false);
		expect(await store.of('mia@x.org')).toEqual(['cancan']);
	});

	it('lets the oldest go when the list is full', async () => {
		const store = make();
		for (let i = 0; i <= LIST_LIMIT; i++) await store.set('mia@x.org', `p${i}`, true, new Date(Date.UTC(2027, 0, 1, 0, i)).toISOString());
		const list = await store.of('mia@x.org');
		expect(list).toHaveLength(LIST_LIMIT);
		expect(list[0]).toBe('p1');
	});

	it('forgets one member only', async () => {
		const store = make();
		await store.set('mia@x.org', 'egmont', true);
		await store.set('paul@x.org', 'egmont', true);
		await store.forget('mia@x.org');
		expect(await store.of('mia@x.org')).toEqual([]);
		expect(await store.of('paul@x.org')).toEqual(['egmont']);
	});
});
