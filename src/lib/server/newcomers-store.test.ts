import { expect, it } from 'vitest';
import { MAX_KEPT } from '#lib/newcomers/newcomers.ts';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryNewcomerStore, SqlNewcomerStore } from './newcomers-store.ts';

const person = (email: string, askedAt: string, instrument = 'Fagott') => ({ email, name: 'Nele Neu', instrument, orchestra: 'A', askedAt });

describeStore('newcomers', { sql: (db) => new SqlNewcomerStore(db), memory: () => new MemoryNewcomerStore() }, (make) => {
	it('keeps one request per address; asking again waits anew', async () => {
		const store = make();
		await store.add(person('nele@x.org', '2027-01-01'));
		await store.add(person('ole@x.org', '2027-01-02'));
		await store.setAnswered('nele@x.org', '2027-01-03');
		expect((await store.list())[0]).toEqual({ ...person('nele@x.org', '2027-01-01'), answeredAt: '2027-01-03' });
		await store.add(person('nele@x.org', '2027-01-04', 'Oboe'));
		expect(await store.list()).toEqual([{ ...person('ole@x.org', '2027-01-02'), answeredAt: null }, { ...person('nele@x.org', '2027-01-04', 'Oboe'), answeredAt: null }]);
	});

	it('removes one, and everyone who asked before a day', async () => {
		const store = make();
		for (const [i, email] of ['a@x.org', 'b@x.org', 'c@x.org'].entries()) await store.add(person(email, `2027-01-0${i + 1}T10:00:00.000Z`));
		await store.remove('c@x.org');
		await store.prune('2027-01-02');
		expect((await store.list()).map((each) => each.email)).toEqual(['b@x.org']);
	});

	it('takes no more than it can hold, but still updates who is there', async () => {
		const store = make();
		for (let i = 0; i < MAX_KEPT + 1; i++) await store.add(person(`n${i}@x.org`, '2027-01-01'));
		await store.add(person('n0@x.org', '2027-01-02'));
		const list = await store.list();
		expect(list).toHaveLength(MAX_KEPT);
		expect(list.at(-1)).toMatchObject({ email: 'n0@x.org', askedAt: '2027-01-02' });
	});
});
