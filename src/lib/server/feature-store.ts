import { env } from 'cloudflare:workers';
import type { D1 } from './db/sql.ts';
import { isDemo } from './env.ts';

/**
 * Where a feature's own tables are kept (Dienste, trips, polls, the album …): in D1, the binding
 * "DB", on a deployment; in memory with sample data in the demo. A feature names its two stores
 * here and gets one function that answers with the right one.
 */

const resets = new Set<() => void>();

/** Something the demo keeps in memory: made on first use, and again after resetDemoStores(). */
export function demoState<T>(make: () => T): () => T {
	let kept: { state: T } | undefined;
	resets.add(() => (kept = undefined));
	return () => (kept ??= { state: make() }).state;
}

/** Every feature back to its sample data: the demo's "Zurücksetzen". New features are in by themselves. */
export function resetDemoStores() {
	for (const reset of resets) reset();
}

/**
 * The feature's store; null without a database, then the feature says it isn't set up. `demo`
 * may answer with a promise when filling in the sample data takes one.
 *
 * On D1 one store per binding is kept between requests (#346): a store makes its tables on first
 * use and remembers that it did, which a new store on every call never could.
 */
export function featureStore<S, D>(sql: (db: D1) => S, demo: () => D): () => S | D | null {
	const demoStore = demoState(demo);
	let kept: { db: D1; store: S } | undefined;
	return () => {
		if (isDemo()) return demoStore();
		const db = (env as { DB?: D1 }).DB;
		if (!db) return null;
		if (kept?.db !== db) kept = { db, store: sql(db) };
		return kept.store;
	};
}
