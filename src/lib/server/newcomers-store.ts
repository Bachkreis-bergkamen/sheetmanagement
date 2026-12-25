import { MAX_KEPT, type Newcomer } from '#lib/newcomers/newcomers.ts';
import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

/**
 * Who asked to play along (#621), one row per address: in D1 with plain SQL on a deployment, in
 * memory for the demo and tests; both behave the same.
 */
export interface NewcomerStore {
	list(): Promise<Newcomer[]>;
	/** Asking again takes the new details and waits anew. Beyond MAX_KEPT nothing is added. */
	add(person: Omit<Newcomer, 'answeredAt'>): Promise<void>;
	setAnswered(email: string, at: string | null): Promise<void>;
	remove(email: string): Promise<void>;
	/** Deletes who asked before this day; from the daily retention job. */
	prune(before: string): Promise<void>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS newcomers (
		email TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		instrument TEXT NOT NULL,
		orchestra TEXT NOT NULL,
		asked_at TEXT NOT NULL,
		answered_at TEXT
	)`
];

export class SqlNewcomerStore implements NewcomerStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	private async run(sql: string, ...values: unknown[]) {
		await this.ready();
		await this.db.prepare(sql).bind(...values).run();
	}

	async list() {
		await this.ready();
		return (await this.db.prepare('SELECT email, name, instrument, orchestra, asked_at AS askedAt, answered_at AS answeredAt FROM newcomers ORDER BY asked_at').all<Newcomer>()).results;
	}

	add({ email, name, instrument, orchestra, askedAt }: Omit<Newcomer, 'answeredAt'>) {
		return this.run(
			`INSERT INTO newcomers (email, name, instrument, orchestra, asked_at)
			 SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT count(*) FROM newcomers WHERE email <> ?1) < ?6
			 ON CONFLICT (email) DO UPDATE SET name = excluded.name, instrument = excluded.instrument, orchestra = excluded.orchestra, asked_at = excluded.asked_at, answered_at = NULL`,
			email,
			name,
			instrument,
			orchestra,
			askedAt,
			MAX_KEPT
		);
	}

	setAnswered(email: string, at: string | null) {
		return this.run('UPDATE newcomers SET answered_at = ? WHERE email = ?', at, email);
	}

	remove(email: string) {
		return this.run('DELETE FROM newcomers WHERE email = ?', email);
	}

	prune(before: string) {
		return this.run('DELETE FROM newcomers WHERE asked_at < ?', before);
	}
}

export class MemoryNewcomerStore implements NewcomerStore {
	private readonly people = new Map<string, Newcomer>();

	async list() {
		return [...this.people.values()].map((person) => ({ ...person })).sort((a, b) => a.askedAt.localeCompare(b.askedAt));
	}

	async add({ email, name, instrument, orchestra, askedAt }: Omit<Newcomer, 'answeredAt'>) {
		if (this.people.has(email) || this.people.size < MAX_KEPT) this.people.set(email, { email, name, instrument, orchestra, askedAt, answeredAt: null });
	}

	async setAnswered(email: string, at: string | null) {
		const person = this.people.get(email);
		if (person) person.answeredAt = at;
	}

	async remove(email: string) {
		this.people.delete(email);
	}

	async prune(before: string) {
		for (const person of this.people.values()) if (person.askedAt < before) this.people.delete(person.email);
	}
}
