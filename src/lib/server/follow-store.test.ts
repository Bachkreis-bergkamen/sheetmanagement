import { expect, it } from 'vitest';
import type { Follow } from '#lib/practice/follow.ts';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryFollowStore, SqlFollowStore } from './follow-store.ts';

const follow = (at: number): Follow => ({ cues: [{ at, page: 1, x0: 0.1, x1: 0.9, y0: 0.2, y1: 0.3 }], end: at + 5 });

describeStore('follows', { sql: (db) => new SqlFollowStore(db), memory: () => new MemoryFollowStore() }, (make) => {
	it('keeps one per part and recording', async () => {
		const store = make();
		await store.save('viola', 'video', follow(3));
		await store.save('viola', 'audio', follow(4));
		await store.save('horn', 'video', follow(5));
		expect(await store.of('viola')).toEqual({ video: follow(3), audio: follow(4) });
		expect(await store.of('horn')).toEqual({ video: follow(5) });
		expect(await store.of('flute')).toEqual({});
	});

	it('replaces the lines when they are tapped again', async () => {
		const store = make();
		await store.save('viola', 'video', follow(3));
		await store.save('viola', 'video', follow(8));
		expect(await store.of('viola')).toEqual({ video: follow(8) });
	});
});
