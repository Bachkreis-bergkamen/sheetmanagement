import type { DateInfo } from '#lib/events/date-info.ts';
import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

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

export class SqlDateInfoStore implements DateInfoStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	async all() {
		await this.ready();
		const { results } = await this.db.prepare('SELECT event_id, data FROM date_info').all<{ event_id: string; data: string }>();
		return new Map(results.map((row) => [row.event_id, JSON.parse(row.data) as DateInfo]));
	}

	async of(eventId: string) {
		await this.ready();
		const row = await this.db.prepare('SELECT data FROM date_info WHERE event_id = ?').bind(eventId).first<{ data: string }>();
		return row ? (JSON.parse(row.data) as DateInfo) : null;
	}

	async save(eventId: string, info: DateInfo, now = new Date().toISOString()) {
		await this.ready();
		if (!Object.keys(info).length) {
			await this.db.prepare('DELETE FROM date_info WHERE event_id = ?').bind(eventId).run();
			return;
		}
		await this.db
			.prepare('INSERT INTO date_info (event_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT (event_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
			.bind(eventId, JSON.stringify(info), now)
			.run();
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
