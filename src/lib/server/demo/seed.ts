import { seedDemoPublicConcerts } from '#lib/server/public-concerts.ts';
import { prepareImport } from '../db/schema.ts';
import type { Store } from '../db/types.ts';
import { demoData } from './data.ts';

/** Fills the demo's memory store with the sample data, replacing what's there (#121). */
export async function seedDemoData(store: Store, now = Date.now()): Promise<void> {
	const data = demoData(now);
	await store.importData(prepareImport(Object.fromEntries(data)), [...data.keys()]);
	await seedDemoPublicConcerts(store);
}
