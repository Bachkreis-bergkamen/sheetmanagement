import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

/**
 * The pieces each member still wants to practise (#603), by the piece's id: in D1 with plain SQL
 * on a deployment, in memory for the demo and tests; both behave the same.
 */
export interface PracticeListStore {
	/** The member's pieces, the longest on the list first. */
	of(email: string): Promise<string[]>;
	/** Puts a piece on the list or takes it off; doing either twice changes nothing. */
	set(email: string, pieceId: string, on: boolean, now?: string): Promise<void>;
	forget(email: string): Promise<void>;
}

/** More than anyone practises at once; the oldest make room. */
export const LIST_LIMIT = 100;

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS practice_list (
		email TEXT NOT NULL,
		piece_id TEXT NOT NULL,
		added_at TEXT NOT NULL,
		PRIMARY KEY (email, piece_id)
	)`
];

export class SqlPracticeListStore implements PracticeListStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	async of(email: string) {
		await this.ready();
		const { results } = await this.db.prepare('SELECT piece_id FROM practice_list WHERE email = ? ORDER BY added_at, rowid').bind(email).all<{ piece_id: string }>();
		return results.map((row) => row.piece_id);
	}

	async set(email: string, pieceId: string, on: boolean, now = new Date().toISOString()) {
		await this.ready();
		if (!on) {
			await this.db.prepare('DELETE FROM practice_list WHERE email = ? AND piece_id = ?').bind(email, pieceId).run();
			return;
		}
		await this.db.batch([
			this.db.prepare('INSERT INTO practice_list (email, piece_id, added_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(email, pieceId, now),
			this.db
				.prepare('DELETE FROM practice_list WHERE email = ?1 AND rowid NOT IN (SELECT rowid FROM practice_list WHERE email = ?1 ORDER BY added_at DESC, rowid DESC LIMIT ?2)')
				.bind(email, LIST_LIMIT)
		]);
	}

	async forget(email: string) {
		await this.ready();
		await this.db.prepare('DELETE FROM practice_list WHERE email = ?').bind(email).run();
	}
}

export class MemoryPracticeListStore implements PracticeListStore {
	private readonly kept = new Map<string, Map<string, string>>();

	async of(email: string) {
		return [...(this.kept.get(email) ?? [])].sort(([, a], [, b]) => a.localeCompare(b)).map(([id]) => id);
	}

	async set(email: string, pieceId: string, on: boolean, now = new Date().toISOString()) {
		const list = this.kept.get(email) ?? new Map<string, string>();
		this.kept.set(email, list);
		if (!on) list.delete(pieceId);
		else if (!list.has(pieceId)) list.set(pieceId, now);
		for (const id of (await this.of(email)).slice(0, -LIST_LIMIT)) list.delete(id);
	}

	async forget(email: string) {
		this.kept.delete(email);
	}
}
