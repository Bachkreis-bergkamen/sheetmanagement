import { sqlData } from './data-sql.ts';
import { sqlTickets } from './tickets-sql.ts';
import { fingerprint, type ErrorGroup, type ErrorSource } from '#lib/errors/errors.ts';
import type { Planted } from '#lib/practice/forest.ts';
import type { VitalCount } from '#lib/vitals/vitals.ts';
import { reminderKey, type Account, type MarkShare, type OAuthGrant, type PageCount, type PageMarks, type PartCheck, type PracticeDay, type PushDevice, type SentReminder, type Store, type TourOutcome } from './types.ts';

type ErrorRow = { fingerprint: string; source: ErrorSource; place: string; message: string; status: number | null; count: number; first_at: string; last_at: string; notified: number };
const errorFrom = (row: ErrorRow): ErrorGroup => ({
	fingerprint: row.fingerprint,
	source: row.source,
	place: row.place,
	message: row.message,
	...(row.status ? { status: row.status } : {}),
	count: row.count,
	firstAt: row.first_at,
	lastAt: row.last_at,
	notified: !!row.notified
});

type ShareRow = { id: string; sender: string; file: string; pages: string; created_at: string };
type GrantRow = { id: string; email: string; client_name: string; redirect_host: string; scope: string; refresh_hash: string; created_at: string; used_at: string };
const grantFrom = (row: GrantRow): OAuthGrant => ({
	id: row.id,
	email: row.email,
	client: row.client_name,
	redirectHost: row.redirect_host,
	scope: row.scope,
	refreshHash: row.refresh_hash,
	createdAt: row.created_at,
	usedAt: row.used_at
});

const shareFrom = (row: ShareRow): MarkShare => ({ id: row.id, sender: row.sender, file: row.file, pages: JSON.parse(row.pages), at: row.created_at });

/** The part of a Cloudflare D1 binding this app uses. Plain SQL, no ORM. */
export interface D1 {
	prepare(sql: string): D1Statement;
	/** One result per statement, in order; a SELECT's has its rows in `results`. */
	batch(statements: D1Statement[]): Promise<unknown[]>;
}

export interface D1Statement {
	bind(...values: unknown[]): D1Statement;
	all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
	first<T = Record<string, unknown>>(): Promise<T | null>;
	run(): Promise<unknown>;
}

/** The files in migrations/, by name, in order. The same files `cf d1 migrations apply` uses. */
export const MIGRATIONS: [name: string, sql: string][] = Object.entries(
	import.meta.glob<string>('/migrations/*.sql', { query: '?raw', import: 'default', eager: true })
)
	.map(([path, sql]): [string, string] => [path.split('/').pop()!, sql])
	.sort(([a], [b]) => a.localeCompare(b));

/** The bookkeeping table of `cf d1 migrations apply` (and Wrangler's), so the app and the deploy agree on what ran. */
const BOOKKEEPING = `CREATE TABLE IF NOT EXISTS d1_migrations(
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT UNIQUE,
	applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
)`;

/** A migration file as single statements: D1 prepares one at a time. */
export function statements(sql: string): string[] {
	return sql
		.split('\n')
		.filter((line) => !line.trim().startsWith('--'))
		.join('\n')
		.split(';')
		.map((statement) => statement.trim())
		.filter(Boolean);
}

export function sqlStore(db: D1): Store {
	// Once per isolate: the schema is checked before the first query, not on every one.
	let ready: Promise<unknown> | undefined;
	const schema = () => (ready ??= migrate().catch((cause: unknown) => ((ready = undefined), Promise.reject(cause))));
	const all = async <T>(sql: string, ...values: unknown[]) => (await schema(), (await db.prepare(sql).bind(...values).all<T>()).results);
	const run = async (sql: string, ...values: unknown[]) => (await schema(), await db.prepare(sql).bind(...values).run());
	/**
	 * Writes that belong together (#351): one batch is one transaction and one round trip, so a
	 * failure half-way leaves nothing half done. Long lists go in batches of 50, as for tickets.
	 */
	const together = async (writes: [sql: string, ...values: unknown[]][]) => {
		await schema();
		for (let i = 0; i < writes.length; i += 50) await db.batch(writes.slice(i, i + 50).map(([sql, ...values]) => db.prepare(sql).bind(...values)));
	};

	async function applied(): Promise<string[]> {
		// In one batch: one round trip on every new instance's first request.
		const [, names] = (await db.batch([db.prepare(BOOKKEEPING), db.prepare('SELECT name FROM d1_migrations ORDER BY id')])) as { results: { name: string }[] }[];
		return names.results.map((row) => row.name);
	}

	async function migrate(): Promise<string[]> {
		const done = new Set(await applied());
		const added: string[] = [];
		for (const [name, sql] of MIGRATIONS) {
			if (done.has(name)) continue;
			// One batch is one transaction: the tables and the bookkeeping row land together.
			try {
				await db.batch([...statements(sql).map((statement) => db.prepare(statement)), db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').bind(name)]);
				added.push(name);
			} catch (cause) {
				// Another instance applied it at the same moment: fine, the statements are idempotent.
				if (!(await applied()).includes(name)) throw cause;
			}
		}
		return added;
	}

	return {
		kind: 'd1',
		async schemaVersion() {
			return (await applied()).at(-1) ?? null;
		},
		migrate,

		async savePush(device) {
			await run(
				`INSERT INTO push_subscriptions (endpoint, email, p256dh, auth) VALUES (?, ?, ?, ?)
				 ON CONFLICT (endpoint) DO UPDATE SET email = excluded.email, p256dh = excluded.p256dh, auth = excluded.auth`,
				device.endpoint,
				device.email,
				device.p256dh,
				device.auth
			);
		},
		async deletePush(endpoint) {
			await run('DELETE FROM push_subscriptions WHERE endpoint = ?', endpoint);
		},
		pushOf: (email) =>
			all<PushDevice>('SELECT endpoint, email, p256dh, auth, created_at AS createdAt FROM push_subscriptions WHERE email = ? ORDER BY created_at', email),
		allPush: () => all<PushDevice>('SELECT endpoint, email, p256dh, auth FROM push_subscriptions ORDER BY email, created_at'),

		async sentReminders(kind, subjects) {
			const sent = new Set<string>();
			// D1 binds at most 100 values per statement.
			for (let i = 0; i < subjects.length; i += 90) {
				const chunk = subjects.slice(i, i + 90);
				const rows = await all<{ subject: string; recipient: string }>(
					`SELECT subject, recipient FROM reminders_sent WHERE kind = ? AND subject IN (${chunk.map(() => '?').join(', ')})`,
					kind,
					...chunk
				);
				for (const row of rows) sent.add(reminderKey(row.subject, row.recipient));
			}
			return sent;
		},
		async logReminder(kind, subject, recipient) {
			await run('INSERT OR IGNORE INTO reminders_sent (kind, subject, recipient) VALUES (?, ?, ?)', kind, subject, recipient);
		},
		remindersOf: (recipient) =>
			all<SentReminder>('SELECT kind, subject, sent_at AS sentAt FROM reminders_sent WHERE recipient = ? ORDER BY sent_at, kind, subject', recipient),
		async deleteRemindersOf(recipient) {
			await run('DELETE FROM reminders_sent WHERE recipient = ?', recipient);
		},
		async pruneReminders(days) {
			await run(`DELETE FROM reminders_sent WHERE sent_at < datetime('now', ?)`, `-${days} days`);
		},

		async mailOptOuts() {
			return new Set((await all<{ email: string }>('SELECT email FROM email_opt_out')).map((row) => row.email));
		},
		async setMailOptOut(email, off) {
			if (off) await run('INSERT OR IGNORE INTO email_opt_out (email) VALUES (?)', email);
			else await run('DELETE FROM email_opt_out WHERE email = ?', email);
		},

		async accountOf(email) {
			const [row] = await all<Account>('SELECT email, password_hash AS passwordHash, stamp FROM accounts WHERE email = ?', email);
			return row ?? null;
		},
		async saveAccount({ email, passwordHash, stamp }) {
			await run(
				`INSERT INTO accounts (email, password_hash, stamp) VALUES (?, ?, ?)
				 ON CONFLICT (email) DO UPDATE SET password_hash = excluded.password_hash, stamp = excluded.stamp, updated_at = datetime('now')`,
				email,
				passwordHash,
				stamp
			);
		},
		async deleteAccount(email) {
			await run('DELETE FROM accounts WHERE email = ?', email);
		},

		async sessionsEndedAt(email) {
			const [row] = await all<{ at: number }>('SELECT ended_at AS at FROM session_ends WHERE email = ?', email);
			return row?.at ?? null;
		},
		async endSessions(emails, at) {
			for (const email of emails) await run('INSERT INTO session_ends (email, ended_at) VALUES (?, ?) ON CONFLICT (email) DO UPDATE SET ended_at = excluded.ended_at', email, at);
		},
		async forgetSessionEnds(emails) {
			for (const email of emails) await run('DELETE FROM session_ends WHERE email = ?', email);
		},

		async countPage(day, route, role) {
			await run(`INSERT INTO page_counts (day, route, role, views) VALUES (?, ?, ?, 1) ON CONFLICT (day, route, role) DO UPDATE SET views = views + 1`, day, route, role);
		},
		async pageCounts(since) {
			return all<PageCount>(
				'SELECT route, role, SUM(views) AS views FROM page_counts WHERE day >= ? GROUP BY route, role ORDER BY views DESC, route, role',
				since
			);
		},
		async prunePageCounts(before) {
			await run('DELETE FROM page_counts WHERE day < ?', before);
		},

		async countVitals(day, samples) {
			if (!samples.length) return;
			await together(
				samples.map((sample): [string, ...unknown[]] => [
					`INSERT INTO web_vitals (day, route, device, metric, bucket, count) VALUES (?, ?, ?, ?, ?, 1)
					 ON CONFLICT (day, route, device, metric, bucket) DO UPDATE SET count = count + 1`,
					day,
					sample.route,
					sample.device,
					sample.metric,
					sample.bucket
				])
			);
		},
		async vitals(since) {
			return all<VitalCount>(
				'SELECT route, device, metric, bucket, SUM(count) AS count FROM web_vitals WHERE day >= ? GROUP BY route, device, metric, bucket',
				since
			);
		},
		async pruneVitals(before) {
			await run('DELETE FROM web_vitals WHERE day < ?', before);
		},

		async tourOf(email) {
			const [row] = await all<{ outcome: TourOutcome }>('SELECT outcome FROM tour_seen WHERE email = ?', email);
			return row?.outcome ?? null;
		},
		async setTour(email, outcome) {
			if (outcome) await run(`INSERT INTO tour_seen (email, outcome) VALUES (?, ?) ON CONFLICT (email) DO UPDATE SET outcome = excluded.outcome, created_at = datetime('now')`, email, outcome);
			else await run('DELETE FROM tour_seen WHERE email = ?', email);
		},

		async practiceOn(email) {
			return (await all('SELECT 1 FROM practice_opt_in WHERE email = ?', email)).length > 0;
		},
		async setPracticeOn(email, on) {
			if (on) await run('INSERT OR IGNORE INTO practice_opt_in (email) VALUES (?)', email);
			else await run('DELETE FROM practice_opt_in WHERE email = ?', email);
		},
		async addPractice(email, day, seconds, cap) {
			await run(
				`INSERT INTO practice_days (email, day, seconds) VALUES (?, ?, MIN(?, ?))
				 ON CONFLICT (email, day) DO UPDATE SET seconds = MIN(seconds + excluded.seconds, ?)`,
				email,
				day,
				seconds,
				cap,
				cap
			);
		},
		practiceOf: (email) => all<PracticeDay>('SELECT day, seconds FROM practice_days WHERE email = ? ORDER BY day', email),
		async deletePractice(email) {
			await run('DELETE FROM practice_days WHERE email = ?', email);
		},

		inForest: async (email) => (await all('SELECT 1 FROM practice_forest WHERE email = ?', email)).length > 0,
		async setInForest(email, on) {
			if (on) await run('INSERT OR IGNORE INTO practice_forest (email) VALUES (?)', email);
			else await run('DELETE FROM practice_forest WHERE email = ?', email);
		},
		forest: (since) =>
			all<Planted>(
				`SELECT f.email, COALESCE(SUM(d.seconds), 0) AS total, COALESCE(SUM(CASE WHEN d.day >= ? THEN d.seconds END), 0) AS since
				FROM practice_forest f JOIN practice_opt_in o ON o.email = f.email LEFT JOIN practice_days d ON d.email = f.email
				GROUP BY f.email`,
				since
			),

		async drillSharing(email) {
			const [row] = await all<{ board: number; leaders: number; parents: number }>('SELECT board, leaders, parents FROM drill_sharing WHERE email = ?', email);
			return row ? { board: !!row.board, leaders: !!row.leaders, parents: !!row.parents } : null;
		},
		async drillSharingAll() {
			const rows = await all<{ email: string; board: number; leaders: number; parents: number }>('SELECT email, board, leaders, parents FROM drill_sharing');
			return new Map(rows.map((row) => [row.email, { board: !!row.board, leaders: !!row.leaders, parents: !!row.parents }]));
		},
		async setDrillSharing(email, sharing) {
			if (sharing.board || sharing.leaders || sharing.parents) {
				await run(
					`INSERT INTO drill_sharing (email, board, leaders, parents) VALUES (?, ?, ?, ?)
					 ON CONFLICT (email) DO UPDATE SET board = excluded.board, leaders = excluded.leaders, parents = excluded.parents, updated_at = datetime('now')`,
					email,
					sharing.board ? 1 : 0,
					sharing.leaders ? 1 : 0,
					sharing.parents ? 1 : 0
				);
			} else {
				await together([
					['DELETE FROM drill_sharing WHERE email = ?', email],
					['DELETE FROM drill_days WHERE email = ?', email]
				]);
			}
		},
		async saveDrillDays(email, rows) {
			await together(
				rows.map((row) => [
					`INSERT INTO drill_days (email, day, skill, answers, right_answers, seconds) VALUES (?, ?, ?, ?, ?, ?)
					 ON CONFLICT (email, day, skill) DO UPDATE SET answers = excluded.answers, right_answers = excluded.right_answers, seconds = excluded.seconds`,
					email,
					row.day,
					row.skill,
					row.answers,
					row.right,
					row.seconds
				])
			);
		},
		async drillDaysOf(emails, since) {
			if (!emails.length) return [];
			const rows = await all<{ email: string; day: string; skill: string; answers: number; right_answers: number; seconds: number }>(
				`SELECT email, day, skill, answers, right_answers, seconds FROM drill_days WHERE day >= ? AND email IN (SELECT value FROM json_each(?)) ORDER BY day, email, skill`,
				since,
				JSON.stringify(emails)
			);
			return rows.map((row) => ({ email: row.email, day: row.day, skill: row.skill, answers: row.answers, right: row.right_answers, seconds: row.seconds }));
		},
		async drillConsentOf(child) {
			const [row] = await all<{ parent: string }>('SELECT parent FROM drill_parent_consent WHERE child = ?', child);
			return row?.parent ?? null;
		},
		async setDrillConsent(child, parent, allowed) {
			if (allowed) await run('INSERT INTO drill_parent_consent (child, parent) VALUES (?, ?) ON CONFLICT (child) DO UPDATE SET parent = excluded.parent', child, parent);
			else await run('DELETE FROM drill_parent_consent WHERE child = ?', child);
		},
		async photoConsentAll() {
			const rows = await all<{ email: string; allowed: number; by_email: string; updated_at: string }>('SELECT email, allowed, by_email, updated_at FROM photo_consent');
			return new Map(rows.map((row) => [row.email, { allowed: !!row.allowed, by: row.by_email, at: row.updated_at }]));
		},
		async setPhotoConsent(email, allowed, by) {
			if (allowed === null) await run('DELETE FROM photo_consent WHERE email = ?', email);
			else
				await run(
					`INSERT INTO photo_consent (email, allowed, by_email) VALUES (?, ?, ?)
					 ON CONFLICT (email) DO UPDATE SET allowed = excluded.allowed, by_email = excluded.by_email, updated_at = datetime('now')`,
					email,
					allowed ? 1 : 0,
					by
				);
		},
		async drillUnlocksOf(email) {
			const rows = await all<{ card: string }>('SELECT card FROM drill_unlocks WHERE email = ? ORDER BY card', email);
			return rows.map((row) => row.card);
		},
		async drillUnlocksAll() {
			const rows = await all<{ email: string; card: string }>('SELECT email, card FROM drill_unlocks ORDER BY email, card');
			const result = new Map<string, string[]>();
			for (const row of rows) result.set(row.email, [...(result.get(row.email) ?? []), row.card]);
			return result;
		},
		async setDrillUnlocks(email, cards, by) {
			// Together: if an insert fails, the member keeps the drills they had.
			await together([
				['DELETE FROM drill_unlocks WHERE email = ?', email],
				...[...new Set(cards)].map((card): [string, ...unknown[]] => ['INSERT INTO drill_unlocks (email, card, granted_by) VALUES (?, ?, ?)', email, card, by])
			]);
		},
		async replaceGrantor(email, stand) {
			await together([
				['UPDATE drill_unlocks SET granted_by = ? WHERE granted_by = ?', stand, email],
				['UPDATE photo_consent SET by_email = ? WHERE by_email = ?', stand, email]
			]);
		},
		async drillProgressOf(email) {
			const [row] = await all<{ data: string }>('SELECT data FROM drill_progress WHERE email = ?', email);
			return row?.data ?? null;
		},
		async setDrillProgress(email, json) {
			if (json === null) await run('DELETE FROM drill_progress WHERE email = ?', email);
			else
				await run(
					`INSERT INTO drill_progress (email, data) VALUES (?, ?) ON CONFLICT (email) DO UPDATE SET data = excluded.data, updated_at = datetime('now')`,
					email,
					json
				);
		},
		async marksOf(email, file) {
			const rows = await all<{ file: string; page: number; strokes: string }>(
				`SELECT file, page, strokes FROM practice_marks WHERE email = ?${file === undefined ? '' : ' AND file = ?'} ORDER BY file, page`,
				...(file === undefined ? [email] : [email, file])
			);
			return rows.map((row): PageMarks => ({ file: row.file, page: row.page, strokes: JSON.parse(row.strokes) }));
		},
		async saveMarks(email, file, page, strokes) {
			if (!strokes.length) await run('DELETE FROM practice_marks WHERE email = ? AND file = ? AND page = ?', email, file, page);
			else
				await run(
					`INSERT INTO practice_marks (email, file, page, strokes) VALUES (?, ?, ?, ?)
					 ON CONFLICT (email, file, page) DO UPDATE SET strokes = excluded.strokes, updated_at = datetime('now')`,
					email,
					file,
					page,
					JSON.stringify(strokes)
				);
		},
		async deleteMarks(email) {
			await together([
				['DELETE FROM practice_marks WHERE email = ?', email],
				['DELETE FROM mark_share_answers WHERE email = ? OR share IN (SELECT id FROM mark_shares WHERE sender = ?)', email, email],
				['DELETE FROM mark_shares WHERE sender = ?', email]
			]);
		},

		async shareMarks(sender, file, pages) {
			const id = crypto.randomUUID();
			// A new offer: everyone answers it anew.
			await together([
				['DELETE FROM mark_share_answers WHERE share IN (SELECT id FROM mark_shares WHERE sender = ? AND file = ?)', sender, file],
				[
					`INSERT INTO mark_shares (id, sender, file, pages) VALUES (?, ?, ?, ?)
					 ON CONFLICT (sender, file) DO UPDATE SET id = excluded.id, pages = excluded.pages, created_at = datetime('now')`,
					id,
					sender,
					file,
					JSON.stringify(pages)
				]
			]);
			return (await this.shareById(id))!;
		},
		async unshareMarks(sender, file) {
			await together([
				['DELETE FROM mark_share_answers WHERE share IN (SELECT id FROM mark_shares WHERE sender = ? AND file = ?)', sender, file],
				['DELETE FROM mark_shares WHERE sender = ? AND file = ?', sender, file]
			]);
		},
		async shareById(id) {
			const [row] = await all<ShareRow>('SELECT id, sender, file, pages, created_at FROM mark_shares WHERE id = ?', id);
			return row ? shareFrom(row) : null;
		},
		async shareOf(sender, file) {
			const [row] = await all<ShareRow>('SELECT id, sender, file, pages, created_at FROM mark_shares WHERE sender = ? AND file = ?', sender, file);
			return row ? shareFrom(row) : null;
		},
		async sharesFor(email, file) {
			const rows = await all<ShareRow>(
				`SELECT id, sender, file, pages, created_at FROM mark_shares
				 WHERE file = ? AND sender != ? AND id NOT IN (SELECT share FROM mark_share_answers WHERE email = ?)
				 ORDER BY created_at DESC, id`,
				file,
				email,
				email
			);
			return rows.map(shareFrom);
		},
		async answerShare(id, email, answer) {
			await run(
				`INSERT INTO mark_share_answers (share, email, answer) VALUES (?, ?, ?)
				 ON CONFLICT (share, email) DO UPDATE SET answer = excluded.answer, answered_at = datetime('now')`,
				id,
				email,
				answer
			);
		},

		async partChecks() {
			const rows = await all<{ file_id: string; modified: string; pages: number | null; skipped: number; dismissed: number }>(
				'SELECT file_id, modified, pages, skipped, dismissed FROM part_checks'
			);
			return rows.map((row): PartCheck => ({ fileId: row.file_id, modified: row.modified, pages: row.pages, skipped: !!row.skipped, dismissed: !!row.dismissed }));
		},
		async savePartCheck(check) {
			await run(
				`INSERT INTO part_checks (file_id, modified, pages, skipped) VALUES (?, ?, ?, ?)
				 ON CONFLICT (file_id) DO UPDATE SET
					dismissed = CASE WHEN modified = excluded.modified THEN dismissed ELSE 0 END,
					modified = excluded.modified, pages = excluded.pages, skipped = excluded.skipped, checked_at = datetime('now')`,
				check.fileId,
				check.modified,
				check.pages,
				check.skipped ? 1 : 0
			);
		},
		async dismissPartCheck(fileId) {
			await run('UPDATE part_checks SET dismissed = 1 WHERE file_id = ?', fileId);
		},
		async clearPartChecks() {
			await run('DELETE FROM part_checks');
		},

		async logError(report) {
			await run(
				`INSERT INTO error_log (fingerprint, source, place, message, status) VALUES (?, ?, ?, ?, ?)
				 ON CONFLICT (fingerprint) DO UPDATE SET count = count + 1, last_at = datetime('now'), status = excluded.status`,
				fingerprint(report),
				report.source,
				report.place,
				report.message,
				report.status ?? null
			);
		},
		async errorLog(days) {
			const rows = await all<ErrorRow>(
				`SELECT fingerprint, source, place, message, status, count, first_at, last_at, notified FROM error_log
				 WHERE last_at >= datetime('now', ?) ORDER BY last_at DESC LIMIT 200`,
				`-${days} days`
			);
			return rows.map(errorFrom);
		},
		async markErrorsNotified(fingerprints) {
			for (let i = 0; i < fingerprints.length; i += 90) {
				const chunk = fingerprints.slice(i, i + 90);
				await run(`UPDATE error_log SET notified = 1 WHERE fingerprint IN (${chunk.map(() => '?').join(', ')})`, ...chunk);
			}
		},
		async pruneErrors(days) {
			if (days <= 0) await run('DELETE FROM error_log');
			else await run(`DELETE FROM error_log WHERE last_at < datetime('now', ?)`, `-${days} days`);
		},

		async claimRequest(key) {
			// One statement, so two requests with the same id can't both take it.
			const taken = await all<{ key: string }>(
				`INSERT INTO request_log (key) VALUES (?)
				 ON CONFLICT (key) DO UPDATE SET started_at = datetime('now')
				 WHERE request_log.body IS NULL AND request_log.started_at < datetime('now', '-60 seconds')
				 RETURNING key`,
				key
			);
			if (taken.length) return 'claimed';
			const row = await all<{ status: number | null; body: string | null }>('SELECT status, body FROM request_log WHERE key = ?', key);
			const stored = row[0];
			return stored?.body != null ? { status: stored.status ?? 200, body: stored.body } : 'running';
		},
		async finishRequest(key, result) {
			if (!result) await run('DELETE FROM request_log WHERE key = ?', key);
			else await run('UPDATE request_log SET status = ?, body = ? WHERE key = ?', result.status, result.body, key);
		},
		async pruneRequests(hours) {
			await run(`DELETE FROM request_log WHERE started_at <= datetime('now', ?)`, `-${hours} hours`);
		},

		...sqlData(db, schema),
		...sqlTickets(db, schema),

		async hit(key, windowMinutes) {
			const since = `-${windowMinutes} minutes`;
			const [row] = await all<{ count: number }>(
				`INSERT INTO rate_limits (key, count) VALUES (?, 1)
				 ON CONFLICT (key) DO UPDATE SET
					count = CASE WHEN window_start < datetime('now', ?) THEN 1 ELSE count + 1 END,
					window_start = CASE WHEN window_start < datetime('now', ?) THEN datetime('now') ELSE window_start END
				 RETURNING count`,
				key,
				since,
				since
			);
			return row?.count ?? 1;
		},
		async pruneHits(hours) {
			await run(`DELETE FROM rate_limits WHERE window_start <= datetime('now', ?)`, `-${hours} hours`);
		},

		async grantsOf(email) {
			return (await all<GrantRow>('SELECT * FROM oauth_grants WHERE email = ? ORDER BY used_at DESC', email)).map(grantFrom);
		},
		async grantById(id) {
			const [row] = await all<GrantRow>('SELECT * FROM oauth_grants WHERE id = ?', id);
			return row ? grantFrom(row) : null;
		},
		async saveGrant(grant) {
			await run(
				'INSERT INTO oauth_grants (id, email, client_name, redirect_host, scope, refresh_hash) VALUES (?, ?, ?, ?, ?, ?)',
				grant.id,
				grant.email,
				grant.client,
				grant.redirectHost,
				grant.scope,
				grant.refreshHash
			);
		},
		async rotateGrant(id, from, to) {
			// One statement: of two uses of the same token at once, only one finds the old hash.
			const rows = await all<{ id: string }>(
				`UPDATE oauth_grants SET refresh_hash = ?, used_at = datetime('now') WHERE id = ? AND refresh_hash = ? RETURNING id`,
				to,
				id,
				from
			);
			return rows.length > 0;
		},
		async deleteGrant(id, email) {
			await run('DELETE FROM oauth_grants WHERE id = ? AND email = ?', id, email);
		},
		async deleteGrantsOf(email) {
			await run('DELETE FROM oauth_grants WHERE email = ?', email);
		},
		async pruneGrants(days) {
			await run(`DELETE FROM oauth_grants WHERE used_at <= datetime('now', ?)`, `-${days} days`);
		},

		async getState(key) {
			await schema();
			return (await db.prepare('SELECT value FROM job_state WHERE key = ?').bind(key).first<{ value: string }>())?.value ?? null;
		},
		async setState(key, value) {
			await run(
				`INSERT INTO job_state (key, value) VALUES (?, ?)
				 ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
				key,
				value
			);
		}
	};
}
