import { expect, it } from 'vitest';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryAudienceStore, SqlAudienceStore } from './audience-store.ts';

describeStore('the audience', { sql: (db) => new SqlAudienceStore(db), memory: () => new MemoryAudienceStore() }, (make) => {
	it('counts an address only once it is confirmed; asking again keeps the first link', async () => {
		const store = make();
		expect(await store.ask('a@x.org', 'de', 't1', '2027-01-01')).toBe('t1');
		expect(await store.ask('a@x.org', 'en', 't2', '2027-01-02')).toBe('t1');
		expect(await store.count()).toBe(0);
		expect(await store.confirm('t2', '2027-01-02')).toBe(false);
		expect(await store.confirm('t1', '2027-01-02')).toBe(true);
		expect(await store.confirm('t1', '2027-01-03')).toBe(true);
		expect(await store.count()).toBe(1);
		// On the list already: nothing to confirm any more.
		expect(await store.ask('a@x.org', 'de', 't3', '2027-01-04')).toBeNull();
	});

	it('hands out each released mail once, failed ones after the others', async () => {
		const store = make();
		for (const name of ['a', 'b', 'c', 'offen']) await store.ask(`${name}@x.org`, 'de', name, '2027-01-01');
		for (const token of ['a', 'b', 'c']) await store.confirm(token, '2027-01-01');
		expect(await store.release('fest')).toBe(3);
		expect(await store.release('fest')).toBe(3);
		const [first] = await store.take(1);
		expect(first).toEqual({ concertId: 'fest', email: 'a@x.org', lang: 'de', token: 'a', tries: 0 });
		await store.putBack({ ...first, tries: 1 });
		expect((await store.take(5)).map(({ email }) => email)).toEqual(['b@x.org', 'c@x.org', 'a@x.org']);
		expect(await store.take(5)).toEqual([]);
	});

	it('forgets who leaves, with their waiting mails, and doesn’t put one back', async () => {
		const store = make();
		for (const name of ['a', 'b']) {
			await store.ask(`${name}@x.org`, 'de', name, '2027-01-01');
			await store.confirm(name, '2027-01-01');
		}
		await store.release('fest');
		const [mail] = await store.take(1);
		await store.leave('a');
		await store.putBack(mail);
		await store.remove('b@x.org');
		expect(await store.waiting('fest')).toBe(0);
		expect(await store.count()).toBe(0);
	});

	it('forgets addresses nobody confirmed', async () => {
		const store = make();
		await store.ask('a@x.org', 'de', 'a', '2027-01-01');
		await store.ask('b@x.org', 'de', 'b', '2027-01-01');
		await store.confirm('b', '2027-01-01');
		await store.prune('2027-01-08');
		expect(await store.confirm('a', '2027-01-08')).toBe(false);
		expect(await store.count()).toBe(1);
	});
});
