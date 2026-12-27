import { beforeEach, describe, expect, it, vi } from 'vitest';
import { localD1 } from './db/local-d1.ts';
import type { D1 } from './db/sql.ts';
import { SCHEMA, SqlPollStore } from './polls-store.ts';

const state = vi.hoisted(() => {
	const env: { DB?: unknown } = {};
	// What `cloudflare:workers` reads outside a Worker (the adapter's stand-in for dev and tests).
	Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env } });
	return { demo: false, env };
});
vi.mock('./env.ts', () => ({ isDemo: () => state.demo }));

const { demoState, featureStore, resetDemoStores } = await import('./feature-store.ts');

beforeEach(() => {
	state.demo = false;
	delete state.env.DB;
});

describe('featureStore', () => {
	it('keeps one store per binding, so its tables are made once (#346)', async () => {
		const made: string[] = [];
		const counting = (): D1 => {
			const db = localD1();
			return {
				prepare: (sql) => {
					if (sql.startsWith('CREATE TABLE')) made.push(sql);
					return db.prepare(sql);
				},
				batch: (list) => db.batch(list)
			};
		};
		const store = featureStore((db) => new SqlPollStore(db), () => null);
		state.env.DB = counting();
		const first = store();
		await first!.list();
		await store()!.list();
		expect(store()).toBe(first);
		expect(made).toHaveLength(SCHEMA.length);
		// Another binding (a new deployment, a test) gets its own.
		state.env.DB = counting();
		expect(store()).not.toBe(first);
	});

	it('answers null without a database', () => {
		expect(featureStore(() => 'd1', () => 'demo')()).toBeNull();
	});

	it('never touches the database in the demo', () => {
		state.demo = true;
		state.env.DB = localD1();
		expect(featureStore(() => 'd1', () => 'demo')()).toBe('demo');
	});
});

describe('resetDemoStores', () => {
	it('puts every feature back to its sample data, made anew on the next use', () => {
		const votes = demoState(() => ['sample']);
		const rides = demoState(() => ['sample']);
		votes().push('added');
		rides().push('added');
		expect(votes()).toEqual(['sample', 'added']);
		resetDemoStores();
		expect([votes(), rides()]).toEqual([['sample'], ['sample']]);
	});
});
