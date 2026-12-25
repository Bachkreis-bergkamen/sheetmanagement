import type { Pair } from '#lib/buddies/buddies.ts';
import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

/**
 * Who offers to look after new members, and who looks after whom (#667): in D1 with plain SQL on a
 * deployment, in memory for the demo and tests; both behave the same.
 */
export interface BuddyStore {
	offers(): Promise<string[]>;
	/** Taking an offer back also ends what that member looks after. */
	setOffer(email: string, on: boolean, at?: string): Promise<void>;
	pairs(): Promise<Pair[]>;
	/** A new member has one buddy: another one takes the place of the first. */
	pair(pair: Pair): Promise<void>;
	unpair(newcomer: string): Promise<void>;
	/** Everything with this member in it, on either side. */
	forget(email: string): Promise<void>;
	/** Ends the pairs from before this day; from the daily retention job. */
	prune(before: string): Promise<void>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS buddy_offers (
		email TEXT PRIMARY KEY,
		offered_at TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS buddies (
		newcomer TEXT PRIMARY KEY,
		buddy TEXT NOT NULL,
		since TEXT NOT NULL
	)`
];

export class SqlBuddyStore implements BuddyStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	private async run(sql: string, ...values: unknown[]) {
		await this.ready();
		await this.db.prepare(sql).bind(...values).run();
	}

	async offers() {
		await this.ready();
		return (await this.db.prepare('SELECT email FROM buddy_offers ORDER BY email').all<{ email: string }>()).results.map(({ email }) => email);
	}

	async setOffer(email: string, on: boolean, at = new Date().toISOString()) {
		if (on) return this.run('INSERT INTO buddy_offers (email, offered_at) VALUES (?, ?) ON CONFLICT (email) DO NOTHING', email, at);
		await this.run('DELETE FROM buddies WHERE buddy = ?', email);
		await this.run('DELETE FROM buddy_offers WHERE email = ?', email);
	}

	async pairs() {
		await this.ready();
		return (await this.db.prepare('SELECT newcomer, buddy, since FROM buddies ORDER BY since, newcomer').all<Pair>()).results;
	}

	pair({ newcomer, buddy, since }: Pair) {
		return this.run('INSERT INTO buddies (newcomer, buddy, since) VALUES (?, ?, ?) ON CONFLICT (newcomer) DO UPDATE SET buddy = excluded.buddy, since = excluded.since', newcomer, buddy, since);
	}

	unpair(newcomer: string) {
		return this.run('DELETE FROM buddies WHERE newcomer = ?', newcomer);
	}

	async forget(email: string) {
		await this.setOffer(email, false);
		await this.unpair(email);
	}

	prune(before: string) {
		return this.run('DELETE FROM buddies WHERE since < ?', before);
	}
}

export class MemoryBuddyStore implements BuddyStore {
	private readonly offering = new Set<string>();
	private readonly paired = new Map<string, Pair>();

	async offers() {
		return [...this.offering].sort();
	}

	async setOffer(email: string, on: boolean) {
		if (on) return void this.offering.add(email);
		this.offering.delete(email);
		for (const pair of this.paired.values()) if (pair.buddy === email) this.paired.delete(pair.newcomer);
	}

	async pairs() {
		return [...this.paired.values()].map((pair) => ({ ...pair })).sort((a, b) => a.since.localeCompare(b.since) || a.newcomer.localeCompare(b.newcomer));
	}

	async pair(pair: Pair) {
		this.paired.set(pair.newcomer, { ...pair });
	}

	async unpair(newcomer: string) {
		this.paired.delete(newcomer);
	}

	async forget(email: string) {
		await this.setOffer(email, false);
		await this.unpair(email);
	}

	async prune(before: string) {
		for (const pair of this.paired.values()) if (pair.since < before) this.paired.delete(pair.newcomer);
	}
}
