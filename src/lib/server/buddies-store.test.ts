import { expect, it } from 'vitest';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryBuddyStore, SqlBuddyStore } from './buddies-store.ts';

const pair = (newcomer: string, buddy: string, since = '2027-01-01') => ({ newcomer, buddy, since });

describeStore('buddies', { sql: (db) => new SqlBuddyStore(db), memory: () => new MemoryBuddyStore() }, (make) => {
	it('gives a new member one buddy, the last one chosen', async () => {
		const store = make();
		for (const email of ['b@x.org', 'a@x.org', 'a@x.org']) await store.setOffer(email, true);
		expect(await store.offers()).toEqual(['a@x.org', 'b@x.org']);
		await store.pair(pair('neu@x.org', 'a@x.org'));
		await store.pair(pair('neu@x.org', 'b@x.org', '2027-01-02'));
		expect(await store.pairs()).toEqual([pair('neu@x.org', 'b@x.org', '2027-01-02')]);
		await store.unpair('neu@x.org');
		expect(await store.pairs()).toEqual([]);
	});

	it('ends the pairs of a buddy who takes the offer back', async () => {
		const store = make();
		await store.setOffer('a@x.org', true);
		await store.pair(pair('neu@x.org', 'a@x.org'));
		await store.pair(pair('ole@x.org', 'b@x.org'));
		await store.setOffer('a@x.org', false);
		expect(await store.offers()).toEqual([]);
		expect(await store.pairs()).toEqual([pair('ole@x.org', 'b@x.org')]);
	});

	it('forgets a member on both sides, and pairs from before a day', async () => {
		const store = make();
		await store.setOffer('a@x.org', true);
		await store.pair(pair('neu@x.org', 'a@x.org'));
		await store.pair(pair('a@x.org', 'b@x.org'));
		await store.pair(pair('ole@x.org', 'b@x.org', '2027-02-01'));
		await store.pair(pair('pia@x.org', 'b@x.org', '2026-02-01'));
		await store.forget('a@x.org');
		expect((await store.pairs()).map((each) => each.newcomer)).toEqual(['pia@x.org', 'ole@x.org']);
		await store.prune('2027-01-01');
		expect((await store.pairs()).map((each) => each.newcomer)).toEqual(['ole@x.org']);
	});
});
