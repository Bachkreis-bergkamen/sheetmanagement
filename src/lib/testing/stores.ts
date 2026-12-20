import { describe } from 'vitest';
import type { D1 } from '#lib/server/db/sql.ts';
import { localD1 } from '#lib/server/db/local-d1.ts';

/**
 * Test helper: runs the same tests against both implementations of a store, the SQL one on an
 * in-memory SQLite (as D1 in production) and the in-memory one the demo uses. Both have to
 * behave alike, so every store test is a contract test for the pair.
 *
 *   describeStore('trips', { sql: (db) => new SqlTripStore(db), memory: () => new MemoryTripStore() }, (make) => {
 *     it('…', async () => { const store = make(); … });
 *   });
 *
 * `make` gives a fresh, empty store each time it is called.
 */
export function describeStore<Sql, Memory>(name: string, implementations: { sql: (db: D1) => Sql; memory: () => Memory }, tests: (make: () => Sql | Memory) => void) {
	describe.each([
		['SQLite', () => implementations.sql(localD1())],
		['memory', implementations.memory]
	] as const)(`${name} (%s)`, (_, make) => tests(make));
}
