import { describe, expect, it, vi } from 'vitest';
import { localD1 } from './local-d1.ts';
import { tablesOnce } from './tables.ts';

const SCHEMA = ['CREATE TABLE IF NOT EXISTS a (id TEXT)', 'CREATE INDEX IF NOT EXISTS a_id ON a (id)', 'CREATE TABLE IF NOT EXISTS b (id TEXT)'];

describe('tablesOnce', () => {
	it('makes every table in one round trip, also when asked several times at once', async () => {
		const db = localD1();
		const batch = vi.spyOn(db, 'batch');
		const ready = tablesOnce(db, SCHEMA);
		await Promise.all([ready(), ready()]);
		await ready();
		expect(batch).toHaveBeenCalledTimes(1);
		expect(await db.prepare('SELECT * FROM b').all()).toEqual({ results: [] });
	});

	it('tries again after a failure, and runs the step after the tables', async () => {
		const db = localD1();
		vi.spyOn(db, 'batch').mockRejectedValueOnce(new Error('D1 is away'));
		const then = vi.fn(async () => {});
		const ready = tablesOnce(db, SCHEMA, then);
		await expect(ready()).rejects.toThrow('D1 is away');
		expect(then).not.toHaveBeenCalled();
		await ready();
		expect(then).toHaveBeenCalledTimes(1);
	});
});
