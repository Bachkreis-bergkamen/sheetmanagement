import { expect, it } from 'vitest';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryRehearsalAskStore, SqlRehearsalAskStore } from './rehearsal-asks-store.ts';

const ask = (email: string, pieceId: string, askedAt: string, passage = '', concertId = 'k1') => ({ email, concertId, pieceId, passage, askedAt });

describeStore('rehearsal asks', { sql: (db) => new SqlRehearsalAskStore(db), memory: () => new MemoryRehearsalAskStore() }, (make) => {
	it('keeps one ask per member, concert and piece, with the newest passage', async () => {
		const store = make();
		await store.save(ask('mia@x.org', 'egmont', '2027-01-01'));
		await store.save(ask('paul@x.org', 'egmont', '2027-01-02'));
		await store.save(ask('mia@x.org', 'egmont', '2027-01-03', 'ab Takt 40'));
		await store.save(ask('mia@x.org', 'egmont', '2027-01-04', '', 'k2'));
		expect(await store.forConcert('k1')).toEqual([ask('paul@x.org', 'egmont', '2027-01-02'), ask('mia@x.org', 'egmont', '2027-01-03', 'ab Takt 40')]);
		expect((await store.of('mia@x.org')).map((one) => one.concertId)).toEqual(['k1', 'k2']);
	});

	it('takes back one ask only', async () => {
		const store = make();
		await store.save(ask('mia@x.org', 'egmont', '2027-01-01'));
		await store.save(ask('mia@x.org', 'jesu', '2027-01-02'));
		await store.save(ask('paul@x.org', 'egmont', '2027-01-03'));
		await store.takeBack('mia@x.org', 'k1', 'egmont');
		expect((await store.forConcert('k1')).map((one) => [one.email, one.pieceId])).toEqual([['mia@x.org', 'jesu'], ['paul@x.org', 'egmont']]);
	});

	it('forgets one member, and what is older than a day', async () => {
		const store = make();
		await store.save(ask('mia@x.org', 'egmont', '2027-01-01T10:00:00.000Z'));
		await store.save(ask('paul@x.org', 'egmont', '2027-01-01T10:00:00.000Z'));
		await store.save(ask('paul@x.org', 'jesu', '2027-01-05T10:00:00.000Z'));
		await store.forget('mia@x.org');
		expect(await store.forConcert('k1')).toHaveLength(2);
		await store.prune('2027-01-05');
		expect((await store.of('paul@x.org')).map((one) => one.pieceId)).toEqual(['jesu']);
	});
});
