import { seedDemoPractice } from '../demo/practice.ts';
import { seedDemoData } from '../demo/seed.ts';
import { appEnv, isDemo } from '../env.ts';
import { today } from '../members.ts';
import { memoryStore } from './memory.ts';
import { sqlStore, type D1 } from './sql.ts';
import type { Store } from './types.ts';

/**
 * The app's database: everything people maintain (#186) and what the app writes itself (#161).
 * Deployed it lives in D1 (the DB binding, schema in migrations/); without the binding (demo,
 * tests, dev without Wrangler) in memory.
 */

export { reminderKey, type Account, type DataRow, type DataState, type MarkShare, type OAuthGrant, type PageCount, type PageRole, type PushDevice, type RequestClaim, type ShareAnswer, type StoredResult, type SentReminder, type Store, type TourOutcome } from './types.ts';

let memory: Store | undefined;
let d1: { db: D1; store: Store } | undefined;

export function getStore(): Store {
	const db = isDemo() ? undefined : appEnv().DB;
	if (!db) {
		if (!memory) {
			memory = memoryStore();
			if (isDemo()) {
				// The orchestra's sample data, and the demo member's practice time so its overview has something to show.
				seedDemoData(memory).catch((cause) => console.error('Seeding the demo data failed:', cause));
				seedDemoPractice(memory, today()).catch(() => {});
			}
		}
		return memory;
	}
	if (d1?.db !== db) d1 = { db, store: sqlStore(db) };
	return d1.store;
}
