import { GREETINGS_MAX, type Greeting } from '#lib/favourites/favourites.ts';
import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

/**
 * The audience's votes, as counts only, and their greetings (#668): in D1 with plain SQL on a
 * deployment, in memory for the demo and tests; both behave the same.
 */
export interface FavouriteStore {
	vote(concertId: string, title: string): Promise<void>;
	/** Votes by the piece's title. */
	votes(concertId: string): Promise<Map<string, number>>;
	/** Beyond GREETINGS_MAX for a concert nothing is added. */
	greet(greeting: Omit<Greeting, 'shown'>): Promise<void>;
	/** A concert's greetings, oldest first. */
	greetings(concertId: string): Promise<Greeting[]>;
	/** How many wait to be read, by concert. */
	waiting(): Promise<Map<string, number>>;
	show(concertId: string, id: string): Promise<void>;
	removeGreeting(concertId: string, id: string): Promise<void>;
	/** Deletes greetings nobody let through before this day; from the daily retention job. */
	prune(before: string): Promise<void>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS favourite_votes (
		concert_id TEXT NOT NULL,
		title TEXT NOT NULL,
		votes INTEGER NOT NULL,
		PRIMARY KEY (concert_id, title)
	)`,
	`CREATE TABLE IF NOT EXISTS audience_greetings (
		id TEXT PRIMARY KEY,
		concert_id TEXT NOT NULL,
		text TEXT NOT NULL,
		at TEXT NOT NULL,
		shown INTEGER NOT NULL DEFAULT 0
	)`,
	'CREATE INDEX IF NOT EXISTS audience_greetings_concert ON audience_greetings (concert_id)'
];

export class SqlFavouriteStore implements FavouriteStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	private async run(sql: string, ...values: unknown[]) {
		await this.ready();
		await this.db.prepare(sql).bind(...values).run();
	}

	private async all<T>(sql: string, ...values: unknown[]) {
		await this.ready();
		return (await this.db.prepare(sql).bind(...values).all<T>()).results;
	}

	vote(concertId: string, title: string) {
		return this.run('INSERT INTO favourite_votes (concert_id, title, votes) VALUES (?, ?, 1) ON CONFLICT (concert_id, title) DO UPDATE SET votes = votes + 1', concertId, title);
	}

	async votes(concertId: string) {
		const rows = await this.all<{ title: string; votes: number }>('SELECT title, votes FROM favourite_votes WHERE concert_id = ?', concertId);
		return new Map(rows.map((row) => [row.title, row.votes]));
	}

	greet({ id, concertId, text, at }: Omit<Greeting, 'shown'>) {
		return this.run('INSERT INTO audience_greetings (id, concert_id, text, at) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT count(*) FROM audience_greetings WHERE concert_id = ?2) < ?5', id, concertId, text, at, GREETINGS_MAX);
	}

	async greetings(concertId: string) {
		const rows = await this.all<Omit<Greeting, 'shown'> & { shown: number }>('SELECT id, concert_id AS concertId, text, at, shown FROM audience_greetings WHERE concert_id = ? ORDER BY at, id', concertId);
		return rows.map((row) => ({ ...row, shown: !!row.shown }));
	}

	async waiting() {
		const rows = await this.all<{ id: string; n: number }>('SELECT concert_id AS id, count(*) AS n FROM audience_greetings WHERE shown = 0 GROUP BY concert_id');
		return new Map(rows.map((row) => [row.id, row.n]));
	}

	show(concertId: string, id: string) {
		return this.run('UPDATE audience_greetings SET shown = 1 WHERE concert_id = ? AND id = ?', concertId, id);
	}

	removeGreeting(concertId: string, id: string) {
		return this.run('DELETE FROM audience_greetings WHERE concert_id = ? AND id = ?', concertId, id);
	}

	prune(before: string) {
		return this.run('DELETE FROM audience_greetings WHERE shown = 0 AND at < ?', before);
	}
}

export class MemoryFavouriteStore implements FavouriteStore {
	private readonly counts = new Map<string, Map<string, number>>();
	private notes: Greeting[] = [];

	async vote(concertId: string, title: string) {
		const votes = this.counts.get(concertId) ?? new Map<string, number>();
		this.counts.set(concertId, votes.set(title, (votes.get(title) ?? 0) + 1));
	}

	async votes(concertId: string) {
		return new Map(this.counts.get(concertId));
	}

	async greet(greeting: Omit<Greeting, 'shown'>) {
		if ((await this.greetings(greeting.concertId)).length < GREETINGS_MAX) this.notes.push({ ...greeting, shown: false });
	}

	async greetings(concertId: string) {
		return this.notes
			.filter((note) => note.concertId === concertId)
			.map((note) => ({ ...note }))
			.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
	}

	async waiting() {
		const counts = new Map<string, number>();
		for (const note of this.notes) if (!note.shown) counts.set(note.concertId, (counts.get(note.concertId) ?? 0) + 1);
		return counts;
	}

	async show(concertId: string, id: string) {
		for (const note of this.notes) if (note.concertId === concertId && note.id === id) note.shown = true;
	}

	async removeGreeting(concertId: string, id: string) {
		this.notes = this.notes.filter((note) => note.concertId !== concertId || note.id !== id);
	}

	async prune(before: string) {
		this.notes = this.notes.filter((note) => note.shown || note.at >= before);
	}
}
