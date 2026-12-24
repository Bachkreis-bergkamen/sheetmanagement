import type { D1 } from './sql.ts';

/**
 * Makes a store's tables on first use, so a new D1 database needs no setup step. All of them go
 * in one batch: one round trip on a new instance's first request instead of one per statement.
 * Asking again waits for the same batch; after a failure the next call tries again.
 */
export function tablesOnce(db: D1, schema: string[], then?: () => Promise<void>): () => Promise<void> {
	let ready: Promise<void> | undefined;
	return () =>
		(ready ??= db
			.batch(schema.map((statement) => db.prepare(statement)))
			.then(() => then?.())
			.catch((cause: unknown) => {
				ready = undefined;
				throw cause;
			}));
}
