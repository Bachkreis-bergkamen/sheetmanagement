import type { DateInfo } from '#lib/events/date-info.ts';
import type { D1 } from './db/sql.ts';
import { SqlTables } from './db/tables.ts';

/**
 * Where "Gut zu wissen" of a date is kept (#570), by calendar event id: in D1 with plain SQL on a
 * deployment, in memory for the demo and tests; both behave the same.
 */
export interface DateInfoStore {
	all(): Promise<Map<string, DateInfo>>;
	of(eventId: string): Promise<DateInfo | null>;
	/** An empty info takes the entry away. */
	save(eventId: string, info: DateInfo, now?: string): Promise<void>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS date_info (
		event_id TEXT PRIMARY KEY,
		data TEXT NOT NULL,
		updated_at TEXT NOT NULL
	)`
];

export class SqlDateInfoStore extends SqlTables implements DateInfoStore {
	constructor(db: D1) {
		super(db, SCHEMA);
	}

	async all() {
		const results = await this.rows<{ event_id: string; data: string }>('SELECT event_id, data FROM date_info');
		return new Map(results.map((row) => [row.event_id, JSON.parse(row.data) as DateInfo]));
	}

	async of(eventId: string) {
		const row = await this.row<{ data: string }>('SELECT data FROM date_info WHERE event_id = ?', eventId);
		return row ? (JSON.parse(row.data) as DateInfo) : null;
	}

	async save(eventId: string, info: DateInfo, now = new Date().toISOString()) {
		if (!Object.keys(info).length) {
			await this.run('DELETE FROM date_info WHERE event_id = ?', eventId);
			return;
		}
		await this.run(
			'INSERT INTO date_info (event_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT (event_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
			eventId, JSON.stringify(info), now
		);
	}
}

export class MemoryDateInfoStore implements DateInfoStore {
	private readonly kept = new Map<string, DateInfo>();

	async all() {
		return structuredClone(this.kept);
	}

	async of(eventId: string) {
		return structuredClone(this.kept.get(eventId) ?? null);
	}

	async save(eventId: string, info: DateInfo) {
		if (Object.keys(info).length) this.kept.set(eventId, structuredClone(info));
		else this.kept.delete(eventId);
	}
}
