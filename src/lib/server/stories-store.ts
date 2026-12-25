import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

/**
 * Memories people sent through the orchestra's website (bachkreis-seite #55), until approved seen
 * only by those who approve photos: in D1 with plain SQL on a deployment, in memory for the demo
 * and tests; both behave the same. Pictures lie with the album's, under the story's id.
 */
export interface Story {
	id: string;
	year: number;
	text: string;
	/** As they want it shown below; empty when they'd rather not. */
	name: string;
	photo: { width: number; height: number; bytes: number } | null;
	/** ISO time. */
	sentAt: string;
	/** ISO time; null while it waits. */
	approvedAt: string | null;
}

/** What the person who approves may correct. */
export type StoryWords = Pick<Story, 'year' | 'text' | 'name'>;

export interface StoryStore {
	/** By year, within a year the first sent first. */
	list(only?: 'waiting' | 'approved'): Promise<Story[]>;
	get(id: string): Promise<Story | null>;
	/** False when too many wait already. */
	add(story: Omit<Story, 'approvedAt'>): Promise<boolean>;
	/** On the website from then on; one that already is keeps its time. */
	approve(id: string, words: StoryWords, at: string): Promise<boolean>;
	dropPhoto(id: string): Promise<void>;
	remove(id: string): Promise<void>;
	waitingCount(): Promise<number>;
	photoBytes(): Promise<number>;
}

/** More than anyone would leave lying; a flood of made-up ones ends here. */
export const MAX_WAITING = 100;

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS stories (
		id TEXT PRIMARY KEY,
		year INTEGER NOT NULL,
		text TEXT NOT NULL,
		name TEXT NOT NULL,
		photo_width INTEGER,
		photo_height INTEGER,
		photo_bytes INTEGER,
		sent_at TEXT NOT NULL,
		approved_at TEXT
	)`
];

interface Row {
	id: string;
	year: number;
	text: string;
	name: string;
	photo_width: number | null;
	photo_height: number | null;
	photo_bytes: number | null;
	sent_at: string;
	approved_at: string | null;
}

const fromRow = (row: Row): Story => ({
	id: row.id,
	year: row.year,
	text: row.text,
	name: row.name,
	photo: row.photo_width && row.photo_height ? { width: row.photo_width, height: row.photo_height, bytes: row.photo_bytes ?? 0 } : null,
	sentAt: row.sent_at,
	approvedAt: row.approved_at
});

export class SqlStoryStore implements StoryStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	private async all<T>(sql: string, ...values: unknown[]): Promise<T[]> {
		await this.ready();
		return (await this.db.prepare(sql).bind(...values).all<T>()).results;
	}

	async list(only?: 'waiting' | 'approved') {
		const where = only ? `WHERE approved_at IS ${only === 'approved' ? 'NOT NULL' : 'NULL'}` : '';
		return (await this.all<Row>(`SELECT * FROM stories ${where} ORDER BY year, sent_at, id`)).map(fromRow);
	}

	async get(id: string) {
		const [row] = await this.all<Row>('SELECT * FROM stories WHERE id = ?', id);
		return row ? fromRow(row) : null;
	}

	async add({ id, year, text, name, photo, sentAt }: Omit<Story, 'approvedAt'>) {
		const added = await this.all(
			`INSERT INTO stories (id, year, text, name, photo_width, photo_height, photo_bytes, sent_at)
			 SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT count(*) FROM stories WHERE approved_at IS NULL) < ? RETURNING id`,
			id,
			year,
			text,
			name,
			photo?.width ?? null,
			photo?.height ?? null,
			photo?.bytes ?? null,
			sentAt,
			MAX_WAITING
		);
		return added.length > 0;
	}

	async approve(id: string, { year, text, name }: StoryWords, at: string) {
		return (await this.all('UPDATE stories SET year = ?, text = ?, name = ?, approved_at = coalesce(approved_at, ?) WHERE id = ? RETURNING id', year, text, name, at, id)).length > 0;
	}

	async dropPhoto(id: string) {
		await this.all('UPDATE stories SET photo_width = NULL, photo_height = NULL, photo_bytes = NULL WHERE id = ?', id);
	}

	async remove(id: string) {
		await this.all('DELETE FROM stories WHERE id = ?', id);
	}

	async waitingCount() {
		return (await this.all<{ n: number }>('SELECT count(*) AS n FROM stories WHERE approved_at IS NULL'))[0].n;
	}

	async photoBytes() {
		return (await this.all<{ n: number }>('SELECT coalesce(sum(photo_bytes), 0) AS n FROM stories'))[0].n;
	}
}

export class MemoryStoryStore implements StoryStore {
	private readonly stories = new Map<string, Story>();

	async list(only?: 'waiting' | 'approved') {
		return [...this.stories.values()]
			.filter((story) => !only || (only === 'approved') === !!story.approvedAt)
			.sort((a, b) => a.year - b.year || a.sentAt.localeCompare(b.sentAt) || a.id.localeCompare(b.id))
			.map((story) => ({ ...story }));
	}

	async get(id: string) {
		const story = this.stories.get(id);
		return story ? { ...story } : null;
	}

	async add(story: Omit<Story, 'approvedAt'>) {
		if ((await this.waitingCount()) >= MAX_WAITING) return false;
		this.stories.set(story.id, { ...story, approvedAt: null });
		return true;
	}

	async approve(id: string, { year, text, name }: StoryWords, at: string) {
		const story = this.stories.get(id);
		if (story) Object.assign(story, { year, text, name, approvedAt: story.approvedAt ?? at });
		return !!story;
	}

	async dropPhoto(id: string) {
		const story = this.stories.get(id);
		if (story) story.photo = null;
	}

	async remove(id: string) {
		this.stories.delete(id);
	}

	async waitingCount() {
		return [...this.stories.values()].filter((story) => !story.approvedAt).length;
	}

	async photoBytes() {
		return [...this.stories.values()].reduce((sum, { photo }) => sum + (photo?.bytes ?? 0), 0);
	}
}
