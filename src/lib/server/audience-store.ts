import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

/**
 * Who gets an email about each concert (bachkreis-seite #54), and the mails still to go out: in D1
 * with plain SQL on a deployment, in memory for the demo and tests; both behave the same. Only the
 * address and the language are kept. Until the person confirms it, an address gets nothing.
 */

export type AudienceLang = 'de' | 'en';

export interface AudienceMail {
	concertId: string;
	email: string;
	lang: AudienceLang;
	token: string;
	/** How often sending it failed. */
	tries: number;
}

export interface AudienceStore {
	/**
	 * Notes an address that waits to be confirmed. Returns the token for its link, the same one when
	 * it asks again; null when it is on the list already or the list is full.
	 */
	ask(email: string, lang: AudienceLang, token: string, at: string): Promise<string | null>;
	/** False when the link is unknown, e.g. after a week. Confirming twice is fine. */
	confirm(token: string, at: string): Promise<boolean>;
	/** Deletes the address and what was still to go out to it. */
	leave(token: string): Promise<void>;
	remove(email: string): Promise<void>;
	/** Confirmed addresses. */
	count(): Promise<number>;
	/** One mail to everyone on the list; returns how many. */
	release(concertId: string): Promise<number>;
	waiting(concertId: string): Promise<number>;
	/** The next mails, taken off the list before they're sent: a job that dies loses one rather than sending it twice. */
	take(limit: number): Promise<AudienceMail[]>;
	/** Puts one that didn't go out back; not for someone who left meanwhile. */
	putBack(mail: AudienceMail): Promise<void>;
	/** Deletes addresses nobody confirmed since this time. */
	prune(before: string): Promise<void>;
}

/** Far more than would come to a concert; a flood of made-up addresses ends here. */
export const MAX_ADDRESSES = 2000;

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS audience (
		email TEXT PRIMARY KEY,
		lang TEXT NOT NULL,
		token TEXT NOT NULL UNIQUE,
		asked_at TEXT NOT NULL,
		confirmed_at TEXT
	)`,
	`CREATE TABLE IF NOT EXISTS audience_mails (
		concert_id TEXT NOT NULL,
		email TEXT NOT NULL,
		tries INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (concert_id, email)
	)`
];

export class SqlAudienceStore implements AudienceStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	private async all<T>(sql: string, ...values: unknown[]): Promise<T[]> {
		await this.ready();
		return (await this.db.prepare(sql).bind(...values).all<T>()).results;
	}

	private async run(sql: string, ...values: unknown[]) {
		await this.ready();
		await this.db.prepare(sql).bind(...values).run();
	}

	private readonly number = async (sql: string, ...values: unknown[]) => (await this.all<{ n: number }>(sql, ...values))[0].n;

	async ask(email: string, lang: AudienceLang, token: string, at: string) {
		const [kept] = await this.all<{ token: string }>(
			`INSERT INTO audience (email, lang, token, asked_at)
			 SELECT ?1, ?2, ?3, ?4 WHERE (SELECT count(*) FROM audience WHERE email <> ?1) < ?5
			 ON CONFLICT (email) DO UPDATE SET lang = excluded.lang, asked_at = excluded.asked_at WHERE confirmed_at IS NULL
			 RETURNING token`,
			email,
			lang,
			token,
			at,
			MAX_ADDRESSES
		);
		return kept?.token ?? null;
	}

	async confirm(token: string, at: string) {
		return (await this.all('UPDATE audience SET confirmed_at = coalesce(confirmed_at, ?) WHERE token = ? RETURNING email', at, token)).length > 0;
	}

	async leave(token: string) {
		await this.run('DELETE FROM audience_mails WHERE email = (SELECT email FROM audience WHERE token = ?)', token);
		await this.run('DELETE FROM audience WHERE token = ?', token);
	}

	async remove(email: string) {
		await this.run('DELETE FROM audience_mails WHERE email = ?', email);
		await this.run('DELETE FROM audience WHERE email = ?', email);
	}

	count() {
		return this.number('SELECT count(*) AS n FROM audience WHERE confirmed_at IS NOT NULL');
	}

	async release(concertId: string) {
		await this.run('INSERT INTO audience_mails (concert_id, email) SELECT ?, email FROM audience WHERE confirmed_at IS NOT NULL ON CONFLICT DO NOTHING', concertId);
		return this.waiting(concertId);
	}

	waiting(concertId: string) {
		return this.number('SELECT count(*) AS n FROM audience_mails WHERE concert_id = ?', concertId);
	}

	async take(limit: number) {
		const mails = await this.all<AudienceMail>(
			`SELECT concert_id AS concertId, email, lang, token, tries FROM audience_mails JOIN audience USING (email)
			 WHERE confirmed_at IS NOT NULL ORDER BY tries, concert_id, email LIMIT ?`,
			limit
		);
		if (mails.length) {
			await this.db.batch(mails.map(({ concertId, email }) => this.db.prepare('DELETE FROM audience_mails WHERE concert_id = ? AND email = ?').bind(concertId, email)));
		}
		return mails;
	}

	putBack({ concertId, email, tries }: AudienceMail) {
		return this.run('INSERT INTO audience_mails (concert_id, email, tries) SELECT ?1, email, ?3 FROM audience WHERE email = ?2 ON CONFLICT DO NOTHING', concertId, email, tries);
	}

	prune(before: string) {
		return this.run('DELETE FROM audience WHERE confirmed_at IS NULL AND asked_at < ?', before);
	}
}

export class MemoryAudienceStore implements AudienceStore {
	private readonly people = new Map<string, { email: string; lang: AudienceLang; token: string; askedAt: string; confirmedAt: string | null }>();
	private mails: { concertId: string; email: string; tries: number }[] = [];

	private readonly byToken = (token: string) => [...this.people.values()].find((person) => person.token === token);

	async ask(email: string, lang: AudienceLang, token: string, at: string) {
		const known = this.people.get(email);
		if (known?.confirmedAt || (!known && this.people.size >= MAX_ADDRESSES)) return null;
		const person = { email, lang, token: known?.token ?? token, askedAt: at, confirmedAt: null };
		this.people.set(email, person);
		return person.token;
	}

	async confirm(token: string, at: string) {
		const person = this.byToken(token);
		if (person) person.confirmedAt ??= at;
		return !!person;
	}

	async leave(token: string) {
		const person = this.byToken(token);
		if (person) await this.remove(person.email);
	}

	async remove(email: string) {
		this.people.delete(email);
		this.mails = this.mails.filter((mail) => mail.email !== email);
	}

	async count() {
		return [...this.people.values()].filter((person) => person.confirmedAt).length;
	}

	async release(concertId: string) {
		for (const { email, confirmedAt } of this.people.values()) {
			if (confirmedAt && !this.mails.some((mail) => mail.concertId === concertId && mail.email === email)) this.mails.push({ concertId, email, tries: 0 });
		}
		return this.waiting(concertId);
	}

	async waiting(concertId: string) {
		return this.mails.filter((mail) => mail.concertId === concertId).length;
	}

	async take(limit: number) {
		const next = [...this.mails].sort((a, b) => a.tries - b.tries || a.concertId.localeCompare(b.concertId) || a.email.localeCompare(b.email)).slice(0, limit);
		this.mails = this.mails.filter((mail) => !next.includes(mail));
		return next.map((mail) => {
			const { lang, token } = this.people.get(mail.email)!;
			return { ...mail, lang, token };
		});
	}

	async putBack({ concertId, email, tries }: AudienceMail) {
		if (this.people.has(email)) this.mails.push({ concertId, email, tries });
	}

	async prune(before: string) {
		for (const { email, askedAt, confirmedAt } of this.people.values()) if (!confirmedAt && askedAt < before) this.people.delete(email);
	}
}
