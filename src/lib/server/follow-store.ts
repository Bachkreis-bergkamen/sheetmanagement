import { parseFollow, type Follow } from '#lib/practice/follow.ts';
import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

/**
 * When each line of a part begins in a Hörbeispiel, for the bar that follows it (practice/follow.ts):
 * one per part and recording, for everyone. Nothing says who tapped it. In D1 with plain SQL on a
 * deployment, in memory for the demo and tests; both behave the same.
 */
export interface FollowStore {
	/** The part's follows, by recording. */
	of(file: string): Promise<Record<string, Follow>>;
	/** Replaces what was there for this part and recording. */
	save(file: string, recording: string, follow: Follow): Promise<void>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS score_follows (
		file TEXT NOT NULL,
		recording TEXT NOT NULL,
		follow TEXT NOT NULL,
		updated_at TEXT NOT NULL DEFAULT (datetime('now')),
		PRIMARY KEY (file, recording)
	)`
];

export class SqlFollowStore implements FollowStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	async of(file: string) {
		await this.ready();
		const { results } = await this.db.prepare('SELECT recording, follow FROM score_follows WHERE file = ?').bind(file).all<{ recording: string; follow: string }>();
		return Object.fromEntries(
			results.flatMap(({ recording, follow }) => {
				const read = parseFollow(JSON.parse(follow));
				return read ? [[recording, read]] : [];
			})
		);
	}

	async save(file: string, recording: string, follow: Follow) {
		await this.ready();
		await this.db
			.prepare(
				`INSERT INTO score_follows (file, recording, follow) VALUES (?, ?, ?)
				ON CONFLICT (file, recording) DO UPDATE SET follow = excluded.follow, updated_at = datetime('now')`
			)
			.bind(file, recording, JSON.stringify(follow))
			.run();
	}
}

export class MemoryFollowStore implements FollowStore {
	private readonly kept = new Map<string, Record<string, Follow>>();

	async of(file: string) {
		return { ...this.kept.get(file) };
	}

	async save(file: string, recording: string, follow: Follow) {
		this.kept.set(file, { ...this.kept.get(file), [recording]: follow });
	}
}
