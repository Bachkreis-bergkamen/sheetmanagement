import type { D1 } from './db/sql.ts';
import { SqlTables } from './db/tables.ts';
import type { NewPoll, Poll, PollResponse } from '#lib/polls/polls.ts';

/**
 * Where date polls (#95) are kept. In D1 with plain SQL on a deployment, in memory for the
 * demo; both behave the same, and the tests run the SQL against SQLite.
 */
export interface PollStore {
	list(): Promise<Poll[]>;
	get(id: string): Promise<{ poll: Poll; responses: PollResponse[] } | null>;
	/** The polls not closed yet that this person hasn't answered, newest first: one query for "Wartet auf dich" (#347). */
	unanswered(email: string): Promise<Poll[]>;
	create(poll: NewPoll, by: { email: string; name: string }): Promise<Poll>;
	/** One row per person and poll: answering again replaces the earlier answer. */
	respond(id: string, response: PollResponse): Promise<void>;
	close(id: string, chosen: string[]): Promise<void>;
	reopen(id: string): Promise<void>;
	remove(id: string): Promise<void>;
	/** One person's answers, with the poll's title and options; for their data export (#158). */
	answersOf(email: string): Promise<{ poll: Poll; response: PollResponse }[]>;
	/** How many answers and polls carry this address; for the preview of "Mitglied löschen" (#158). */
	countBy(email: string): Promise<number>;
	/** Puts a pseudonym in place of the person, so the answers still count but aren't theirs (#158). */
	forget(email: string, stand: { email: string; name: string }): Promise<void>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS polls (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		note TEXT,
		options TEXT NOT NULL,
		groups_json TEXT NOT NULL,
		deadline TEXT,
		created_by TEXT NOT NULL,
		created_by_name TEXT NOT NULL,
		created_at TEXT NOT NULL,
		closed_at TEXT,
		chosen TEXT
	)`,
	`CREATE TABLE IF NOT EXISTS poll_responses (
		poll_id TEXT NOT NULL,
		email TEXT NOT NULL,
		name TEXT NOT NULL,
		choices TEXT NOT NULL,
		comment TEXT,
		updated_at TEXT NOT NULL,
		PRIMARY KEY (poll_id, email)
	)`,
	// The section a member's own proposal is for (#622); an organiser's poll has groups and no row here.
	`CREATE TABLE IF NOT EXISTS poll_sections (
		poll_id TEXT PRIMARY KEY,
		section TEXT NOT NULL,
		orchestra TEXT NOT NULL,
		place TEXT
	)`
];

/** Every poll with its section, if it has one. */
const POLLS = 'SELECT polls.*, s.section, s.orchestra, s.place FROM polls LEFT JOIN poll_sections s ON s.poll_id = polls.id';

interface PollRow {
	id: string;
	title: string;
	note: string | null;
	options: string;
	groups_json: string;
	deadline: string | null;
	created_by: string;
	created_by_name: string;
	created_at: string;
	closed_at: string | null;
	chosen: string | null;
	section: string | null;
	orchestra: string | null;
	place: string | null;
}

interface ResponseRow {
	email: string;
	name: string;
	choices: string;
	comment: string | null;
	updated_at: string;
}

const toPoll = (row: PollRow): Poll => ({
	id: row.id,
	title: row.title,
	note: row.note ?? undefined,
	options: JSON.parse(row.options),
	groups: JSON.parse(row.groups_json),
	...(row.section ? { sectional: { section: row.section, orchestra: row.orchestra ?? '', place: row.place ?? undefined } } : {}),
	deadline: row.deadline ?? undefined,
	createdBy: row.created_by,
	createdByName: row.created_by_name,
	createdAt: row.created_at,
	closedAt: row.closed_at ?? undefined,
	// Comma-separated option ids; one id from before #209 reads the same.
	chosen: row.chosen ? row.chosen.split(',') : []
});

const toResponse = (row: ResponseRow): PollResponse => ({
	email: row.email,
	name: row.name,
	choices: JSON.parse(row.choices),
	comment: row.comment ?? undefined,
	updatedAt: row.updated_at
});

const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);

export class SqlPollStore extends SqlTables implements PollStore {
	constructor(db: D1) {
		super(db, SCHEMA);
	}

	async list(): Promise<Poll[]> {
		const results = await this.rows<PollRow>(`${POLLS} ORDER BY polls.created_at DESC`);
		return results.map(toPoll);
	}

	async get(id: string) {
		const row = await this.row<PollRow>(`${POLLS} WHERE polls.id = ?`, id);
		if (!row) return null;
		const results = await this.rows<ResponseRow>('SELECT email, name, choices, comment, updated_at FROM poll_responses WHERE poll_id = ? ORDER BY name', id);
		return { poll: toPoll(row), responses: results.map(toResponse) };
	}

	async unanswered(email: string): Promise<Poll[]> {
		const results = await this.rows<PollRow>(
			`${POLLS} WHERE polls.closed_at IS NULL
				AND NOT EXISTS (SELECT 1 FROM poll_responses WHERE poll_id = polls.id AND email = ?) ORDER BY polls.created_at DESC`,
			email
		);
		return results.map(toPoll);
	}

	async create(poll: NewPoll, by: { email: string; name: string }): Promise<Poll> {
		const created: Poll = { ...poll, id: newId(), createdBy: by.email, createdByName: by.name, createdAt: new Date().toISOString(), chosen: [] };
		const insert = this.db
			.prepare(
				'INSERT INTO polls (id, title, note, options, groups_json, deadline, created_by, created_by_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
			)
			.bind(
				created.id,
				created.title,
				created.note ?? null,
				JSON.stringify(created.options),
				JSON.stringify(created.groups),
				created.deadline ?? null,
				created.createdBy,
				created.createdByName,
				created.createdAt
			);
		const { sectional } = created;
		// Together: a proposal without its section would be for nobody.
		await this.batch([
			insert,
			...(sectional
				? [this.db.prepare('INSERT INTO poll_sections (poll_id, section, orchestra, place) VALUES (?, ?, ?, ?)').bind(created.id, sectional.section, sectional.orchestra, sectional.place ?? null)]
				: [])
		]);
		return created;
	}

	async respond(id: string, response: PollResponse): Promise<void> {
		await this.run(
			`INSERT INTO poll_responses (poll_id, email, name, choices, comment, updated_at) VALUES (?, ?, ?, ?, ?, ?)
				ON CONFLICT (poll_id, email) DO UPDATE SET name = excluded.name, choices = excluded.choices, comment = excluded.comment, updated_at = excluded.updated_at`,
			id, response.email, response.name, JSON.stringify(response.choices), response.comment ?? null, response.updatedAt
		);
	}

	async close(id: string, chosen: string[]): Promise<void> {
		await this.run('UPDATE polls SET closed_at = ?, chosen = ? WHERE id = ?', new Date().toISOString(), chosen.length ? chosen.join(',') : null, id);
	}

	async reopen(id: string): Promise<void> {
		await this.run('UPDATE polls SET closed_at = NULL, chosen = NULL WHERE id = ?', id);
	}

	async remove(id: string): Promise<void> {
		// Together (#351): a poll never stays without its answers or the other way round.
		await this.batch([
			this.db.prepare('DELETE FROM poll_responses WHERE poll_id = ?').bind(id),
			this.db.prepare('DELETE FROM poll_sections WHERE poll_id = ?').bind(id),
			this.db.prepare('DELETE FROM polls WHERE id = ?').bind(id)
		]);
	}

	async answersOf(email: string) {
		const results = await this.rows<PollRow & ResponseRow>(
			`SELECT p.*, s.section, s.orchestra, s.place, r.email, r.name, r.choices, r.comment, r.updated_at
				FROM poll_responses r JOIN polls p ON p.id = r.poll_id LEFT JOIN poll_sections s ON s.poll_id = p.id
				WHERE r.email = ? ORDER BY p.created_at`,
			email
		);
		return results.map((row) => ({ poll: toPoll(row), response: toResponse(row) }));
	}

	async countBy(email: string): Promise<number> {
		const row = await this.row<{ n: number }>(
			'SELECT (SELECT COUNT(*) FROM poll_responses WHERE email = ?) + (SELECT COUNT(*) FROM polls WHERE created_by = ?) AS n',
			email, email
		);
		return row?.n ?? 0;
	}

	async forget(email: string, stand: { email: string; name: string }): Promise<void> {
		await this.batch([
			this.db.prepare('UPDATE poll_responses SET email = ?, name = ?, comment = NULL WHERE email = ?').bind(stand.email, stand.name, email),
			this.db.prepare('UPDATE polls SET created_by = ?, created_by_name = ? WHERE created_by = ?').bind(stand.email, stand.name, email)
		]);
	}
}

export class MemoryPollStore implements PollStore {
	private polls = new Map<string, Poll>();
	private responses = new Map<string, Map<string, PollResponse>>();

	async list(): Promise<Poll[]> {
		return [...this.polls.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((poll) => structuredClone(poll));
	}

	async get(id: string) {
		const poll = this.polls.get(id);
		if (!poll) return null;
		const responses = [...(this.responses.get(id)?.values() ?? [])].sort((a, b) => a.name.localeCompare(b.name));
		return structuredClone({ poll, responses });
	}

	async unanswered(email: string): Promise<Poll[]> {
		return (await this.list()).filter((poll) => !poll.closedAt && !this.responses.get(poll.id)?.has(email));
	}

	async create(poll: NewPoll, by: { email: string; name: string }, createdAt = new Date().toISOString()): Promise<Poll> {
		const created: Poll = { ...structuredClone(poll), id: newId(), createdBy: by.email, createdByName: by.name, createdAt, chosen: [] };
		this.polls.set(created.id, created);
		return structuredClone(created);
	}

	async respond(id: string, response: PollResponse): Promise<void> {
		if (!this.polls.has(id)) return;
		const answers = this.responses.get(id) ?? new Map<string, PollResponse>();
		answers.set(response.email, structuredClone(response));
		this.responses.set(id, answers);
	}

	async close(id: string, chosen: string[]): Promise<void> {
		const poll = this.polls.get(id);
		if (poll) Object.assign(poll, { closedAt: new Date().toISOString(), chosen });
	}

	async reopen(id: string): Promise<void> {
		const poll = this.polls.get(id);
		if (poll) Object.assign(poll, { closedAt: undefined, chosen: [] });
	}

	async remove(id: string): Promise<void> {
		this.polls.delete(id);
		this.responses.delete(id);
	}

	async answersOf(email: string) {
		return [...this.responses]
			.flatMap(([id, answers]) => {
				const poll = this.polls.get(id);
				const response = answers.get(email);
				return poll && response ? [structuredClone({ poll, response })] : [];
			})
			.sort((a, b) => a.poll.createdAt.localeCompare(b.poll.createdAt));
	}

	async countBy(email: string): Promise<number> {
		const answers = [...this.responses.values()].filter((answers) => answers.has(email)).length;
		return answers + [...this.polls.values()].filter((poll) => poll.createdBy === email).length;
	}

	async forget(email: string, stand: { email: string; name: string }): Promise<void> {
		for (const answers of this.responses.values()) {
			const answer = answers.get(email);
			if (!answer) continue;
			answers.delete(email);
			answers.set(stand.email, { ...answer, email: stand.email, name: stand.name, comment: undefined });
		}
		for (const poll of this.polls.values()) if (poll.createdBy === email) Object.assign(poll, { createdBy: stand.email, createdByName: stand.name });
	}
}
