import type { Take } from '#lib/practice/takes.ts';
import type { D1 } from './db/sql.ts';
import { SqlTables } from './db/tables.ts';

/**
 * The records of the practice recordings (#666), in D1 with plain SQL on a deployment, in memory
 * for the demo and tests; both behave the same. The sound is in R2 with the photos, under the id.
 */
export interface TakeStore {
	/** A part's recordings, newest first. */
	of(file: string): Promise<Take[]>;
	/** Everything one member recorded, newest first. */
	by(email: string): Promise<Take[]>;
	get(id: string): Promise<Take | null>;
	add(take: Take): Promise<void>;
	remove(id: string): Promise<void>;
	/** All recordings together, in bytes, against the storage budget. */
	storedBytes(): Promise<number>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS practice_takes (
		id TEXT PRIMARY KEY,
		file TEXT NOT NULL,
		email TEXT NOT NULL,
		label TEXT NOT NULL,
		type TEXT NOT NULL,
		bytes INTEGER NOT NULL,
		seconds INTEGER NOT NULL,
		created_at TEXT NOT NULL
	)`,
	'CREATE INDEX IF NOT EXISTS practice_takes_file ON practice_takes (file)',
	'CREATE INDEX IF NOT EXISTS practice_takes_email ON practice_takes (email)'
];

const COLUMNS = 'id, file, email, label, type, bytes, seconds, created_at AS createdAt';

export class SqlTakeStore extends SqlTables implements TakeStore {
	constructor(db: D1) {
		super(db, SCHEMA);
	}

	private async where(column: string, value: string) {
		return (await this.rows<Take>(`SELECT ${COLUMNS} FROM practice_takes WHERE ${column} = ? ORDER BY created_at DESC, rowid DESC`, value));
	}

	of(file: string) {
		return this.where('file', file);
	}

	by(email: string) {
		return this.where('email', email);
	}

	async get(id: string) {
		return (await this.where('id', id))[0] ?? null;
	}

	async add({ id, file, email, label, type, bytes, seconds, createdAt }: Take) {
		await this.run(
			'INSERT INTO practice_takes (id, file, email, label, type, bytes, seconds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
			id, file, email, label, type, bytes, seconds, createdAt
		);
	}

	async remove(id: string) {
		await this.run('DELETE FROM practice_takes WHERE id = ?', id);
	}

	async storedBytes() {
		return (await this.rows<{ bytes: number }>('SELECT COALESCE(SUM(bytes), 0) AS bytes FROM practice_takes'))[0].bytes;
	}
}

export class MemoryTakeStore implements TakeStore {
	/** Newest first. */
	private takes: Take[] = [];

	async of(file: string) {
		return this.takes.filter((take) => take.file === file).map((take) => ({ ...take }));
	}

	async by(email: string) {
		return this.takes.filter((take) => take.email === email).map((take) => ({ ...take }));
	}

	async get(id: string) {
		const take = this.takes.find((each) => each.id === id);
		return take ? { ...take } : null;
	}

	async add(take: Take) {
		this.takes = [{ ...take }, ...this.takes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	}

	async remove(id: string) {
		this.takes = this.takes.filter((take) => take.id !== id);
	}

	async storedBytes() {
		return this.takes.reduce((sum, take) => sum + take.bytes, 0);
	}
}
