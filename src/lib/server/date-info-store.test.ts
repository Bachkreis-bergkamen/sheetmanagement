import { expect, it } from 'vitest';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryDateInfoStore, SqlDateInfoStore } from './date-info-store.ts';

describeStore('date info', { sql: (db) => new SqlDateInfoStore(db), memory: () => new MemoryDateInfoStore() }, (make) => {
	it('keeps one entry per date, the latest', async () => {
		const store = make();
		await store.save('konzert', { arrive: '16:00' });
		await store.save('konzert', { arrive: '16:15', wear: 'Schwarz' });
		await store.save('probe', { bring: 'Bleistift' });
		expect(await store.of('konzert')).toEqual({ arrive: '16:15', wear: 'Schwarz' });
		expect(await store.all()).toEqual(new Map([['konzert', { arrive: '16:15', wear: 'Schwarz' }], ['probe', { bring: 'Bleistift' }]]));
	});

	it('takes the entry away when everything is emptied', async () => {
		const store = make();
		await store.save('konzert', { wear: 'Schwarz' });
		await store.save('konzert', {});
		expect(await store.of('konzert')).toBeNull();
		expect((await store.all()).size).toBe(0);
	});
});
