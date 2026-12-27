import { expect, it } from 'vitest';
import type { Offer } from '#lib/offers/offers.ts';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryOfferStore, SqlOfferStore } from './offers-store.ts';

const offer = (id: string, email: string, createdAt: string, more: Partial<Offer> = {}): Offer => ({ id, pieceId: 'p1', pieceName: 'Egmont', part: 'Flöte I', email, comment: '', bytes: 100, status: 'waiting', note: '', createdAt, ...more });

describeStore('uploaded parts', { sql: (db) => new SqlOfferStore(db), memory: () => new MemoryOfferStore() }, (make) => {
	it('lists what waits, oldest first, and a member’s own, newest first', async () => {
		const store = make();
		const [a, b, c] = [offer('a', 'ida@x.org', '2027-01-01'), offer('b', 'ole@x.org', '2027-01-02'), offer('c', 'ida@x.org', '2027-01-03')];
		for (const each of [b, a, c]) await store.add(each);
		expect(await store.waiting()).toEqual([a, b, c]);
		expect(await store.waitingCount()).toBe(3);
		expect(await store.by('ida@x.org')).toEqual([c, a]);
		expect(await store.get('b')).toEqual(b);
		await store.remove('b');
		expect(await store.get('b')).toBeNull();
	});

	it('is decided by one person only, and then no longer takes up storage', async () => {
		const store = make();
		await store.add(offer('a', 'ida@x.org', '2027-01-01'));
		expect(await store.storedBytes()).toBe(100);
		expect(await store.move('a', 'waiting', 'declined', 'Seite 2 fehlt')).toBe(true);
		expect(await store.move('a', 'waiting', 'accepted')).toBe(false);
		expect(await store.get('a')).toMatchObject({ status: 'declined', note: 'Seite 2 fehlt' });
		expect(await store.storedBytes()).toBe(0);
	});

	it('forgets old decided ones, never one that still waits', async () => {
		const store = make();
		await store.add(offer('alt', 'ida@x.org', '2026-01-01T10:00:00Z', { status: 'accepted' }));
		await store.add(offer('wartet', 'ida@x.org', '2026-01-01T10:00:00Z'));
		await store.add(offer('neu', 'ida@x.org', '2026-12-01T10:00:00Z', { status: 'accepted' }));
		await store.prune('2026-06-30');
		expect((await store.by('ida@x.org')).map(({ id }) => id).sort()).toEqual(['neu', 'wartet']);
	});
});
