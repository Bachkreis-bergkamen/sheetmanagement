import { expect, it } from 'vitest';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryTakeStore, SqlTakeStore } from './takes-store.ts';

const take = (id: string, file: string, email: string, createdAt: string) => ({ id, file, email, label: `Takt ${id}`, type: 'audio/webm', bytes: 100, seconds: 9, createdAt });

describeStore('practice takes', { sql: (db) => new SqlTakeStore(db), memory: () => new MemoryTakeStore() }, (make) => {
	it('lists a part’s and a member’s recordings, newest first, and counts what they take up', async () => {
		const store = make();
		const [a, b, c] = [take('a', 'f1', 'mia@x.org', '2027-01-01'), take('b', 'f1', 'ole@x.org', '2027-01-02'), take('c', 'f2', 'mia@x.org', '2027-01-03')];
		for (const each of [a, b, c]) await store.add(each);
		expect(await store.of('f1')).toEqual([b, a]);
		expect(await store.by('mia@x.org')).toEqual([c, a]);
		expect(await store.get('b')).toEqual(b);
		expect(await store.storedBytes()).toBe(300);
		await store.remove('b');
		expect(await store.get('b')).toBeNull();
		expect(await store.storedBytes()).toBe(200);
	});

	it('is empty at first', async () => {
		const store = make();
		expect(await store.of('f1')).toEqual([]);
		expect(await store.storedBytes()).toBe(0);
	});
});
