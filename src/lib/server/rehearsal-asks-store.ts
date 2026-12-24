import type { RehearsalAsk } from '#lib/rehearsals/asks.ts';
import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

/**
 * The asks of "Bitte proben" (#615), one per member, concert and piece: in D1 with plain SQL on a
 * deployment, in memory for the demo and tests; both behave the same.
 */
export interface RehearsalAskStore {
	of(email: string): Promise<RehearsalAsk[]>;
	forConcert(concertId: string): Promise<RehearsalAsk[]>;
	/** Asks, or changes the passage. */
	save(ask: RehearsalAsk): Promise<void>;
	takeBack(email: string, concertId: string, pieceId: string): Promise<void>;
	/** Deletes what was asked before this day; from the daily retention job. */
	prune(before: string): Promise<void>;
	forget(email: string): Promise<void>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS rehearsal_asks (
		email TEXT NOT NULL,
		concert_id TEXT NOT NULL,
		piece_id TEXT NOT NULL,
		passage TEXT NOT NULL,
		asked_at TEXT NOT NULL,
		PRIMARY KEY (concert_id, piece_id, email)
	)`
];

const COLUMNS = 'email, concert_id AS concertId, piece_id AS pieceId, passage, asked_at AS askedAt';

export class SqlRehearsalAskStore implements RehearsalAskStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	private async run(sql: string, ...values: string[]) {
		await this.ready();
		await this.db.prepare(sql).bind(...values).run();
	}

	private async read(where: string, value: string) {
		await this.ready();
		return (await this.db.prepare(`SELECT ${COLUMNS} FROM rehearsal_asks WHERE ${where} = ? ORDER BY asked_at`).bind(value).all<RehearsalAsk>()).results;
	}

	of(email: string) {
		return this.read('email', email);
	}

	forConcert(concertId: string) {
		return this.read('concert_id', concertId);
	}

	save({ email, concertId, pieceId, passage, askedAt }: RehearsalAsk) {
		return this.run(
			`INSERT INTO rehearsal_asks (email, concert_id, piece_id, passage, asked_at) VALUES (?, ?, ?, ?, ?)
			 ON CONFLICT (concert_id, piece_id, email) DO UPDATE SET passage = excluded.passage, asked_at = excluded.asked_at`,
			email,
			concertId,
			pieceId,
			passage,
			askedAt
		);
	}

	takeBack(email: string, concertId: string, pieceId: string) {
		return this.run('DELETE FROM rehearsal_asks WHERE email = ? AND concert_id = ? AND piece_id = ?', email, concertId, pieceId);
	}

	prune(before: string) {
		return this.run('DELETE FROM rehearsal_asks WHERE asked_at < ?', before);
	}

	forget(email: string) {
		return this.run('DELETE FROM rehearsal_asks WHERE email = ?', email);
	}
}

export class MemoryRehearsalAskStore implements RehearsalAskStore {
	private asks: RehearsalAsk[] = [];

	private sorted(keep: (ask: RehearsalAsk) => boolean) {
		return this.asks.filter(keep).sort((a, b) => a.askedAt.localeCompare(b.askedAt)).map((ask) => ({ ...ask }));
	}

	async of(email: string) {
		return this.sorted((ask) => ask.email === email);
	}

	async forConcert(concertId: string) {
		return this.sorted((ask) => ask.concertId === concertId);
	}

	async save(ask: RehearsalAsk) {
		await this.takeBack(ask.email, ask.concertId, ask.pieceId);
		this.asks.push({ ...ask });
	}

	async takeBack(email: string, concertId: string, pieceId: string) {
		this.asks = this.asks.filter((ask) => ask.email !== email || ask.concertId !== concertId || ask.pieceId !== pieceId);
	}

	async prune(before: string) {
		this.asks = this.asks.filter((ask) => ask.askedAt >= before);
	}

	async forget(email: string) {
		this.asks = this.asks.filter((ask) => ask.email !== email);
	}
}
