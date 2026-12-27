import { SCHEMA as ALBUM } from './album-store.ts';
import { SCHEMA as AUDIENCE } from './audience-store.ts';
import type { D1, D1Statement } from './db/sql.ts';
import { SCHEMA as DATE_INFO } from './date-info-store.ts';
import { SCHEMA as DUTIES } from './duties-store.ts';
import { SCHEMA as FOLLOWS } from './follow-store.ts';
import { SCHEMA as LENDING } from './lending-store.ts';
import { SCHEMA as NEWCOMERS } from './newcomers-store.ts';
import { SCHEMA as NOTICES } from './parent-notices.ts';
import { SCHEMA as POLLS } from './polls-store.ts';
import { SCHEMA as PRACTICE_LIST } from './practice-list-store.ts';
import { SCHEMA as REHEARSAL_ASKS } from './rehearsal-asks-store.ts';
import { SCHEMA as STORIES } from './stories-store.ts';
import { SCHEMA as BUDDIES } from './buddies-store.ts';
import { SCHEMA as FAVOURITES } from './favourites-store.ts';
import { SCHEMA as OFFERS } from './offers-store.ts';
import { SCHEMA as TAKES } from './takes-store.ts';
import { SCHEMA as TRIPS } from './trips-store.ts';

/**
 * The tables besides the tabs (db/schema.ts) that belong in a backup (#186): their rows go into
 * the file as they are and come back the same way. A new table goes into one of the two lists
 * here; a test fails until it does.
 */
export const BACKUP_TABLES = [
	'polls', 'poll_responses', 'poll_sections',
	'duty_slots', 'duty_takes', 'duty_templates', 'duty_rides',
	'lending_instruments', 'lending_loans', 'lending_services', 'lending_photos',
	'parent_notices',
	'trips', 'trip_participants', 'trip_plan', 'trip_arrangements', 'trip_instruments',
	'ticket_sales', 'ticket_orders', 'tickets',
	'album_photos', 'album_comments', 'album_videos', 'album_own',
	'stories',
	'photo_consent', 'email_opt_out',
	'date_info',
	'score_follows',
	'buddy_offers', 'buddies',
	'favourite_votes', 'audience_greetings'
] as const;

/** Tables a backup leaves out, and why. A restore doesn't touch them. */
export const NOT_BACKED_UP: Record<string, string> = {
	// Too sensitive for a file in Drive (Leon, December 2026).
	trip_lists: 'what people filled in for a trip: diet, medicines, emergency contacts, consents; deleted after it',
	trip_kept: 'the same answers, kept by a member for their next trip',
	kummer_threads: 'confidential',
	kummer_messages: 'confidential',
	kummer_reads: 'confidential',
	accounts: 'password hashes; a new password is set by email',
	session_ends: 'when someone signed out everywhere; those sessions run out by themselves',
	oauth_grants: 'secrets of connected apps; they connect again',
	newcomers: 'people who aren’t members, kept for 60 days at most',
	audience: 'addresses for concert emails; an old copy would write to people who left',
	audience_mails: 'the same, on their way',
	push_subscriptions: 'keys of single devices; turned on again there',
	job_state: 'tokens, and what the jobs noted for themselves',
	// Each member's own practising, nobody else's business.
	practice_opt_in: 'practice',
	practice_days: 'practice',
	practice_forest: 'practice',
	practice_marks: 'practice',
	practice_list: 'practice',
	rehearsal_asks: 'who asked is nobody’s business, and they go away after the rehearsal',
	practice_takes: 'practice; the sound in the photo storage has no copy either',
	part_offers: 'on their way into the archive, where the backup has them; the waiting PDFs have no copy either',
	mark_shares: 'practice',
	mark_share_answers: 'practice',
	drill_sharing: 'practice',
	drill_days: 'practice',
	drill_parent_consent: 'practice',
	drill_unlocks: 'practice',
	drill_progress: 'practice',
	// Logs, counters and what the app works out again.
	reminders_sent: 'log',
	rate_limits: 'counter',
	tour_seen: 'log',
	part_checks: 'worked out again',
	outside_copy: 'what lies in the copy outside; a new one starts from nothing',
	error_log: 'log',
	page_counts: 'counter',
	request_log: 'log',
	web_vitals: 'counter',
	duty_nudges: 'log',
	write_guard: 'always empty',
	data_tabs: 'written by the restore itself'
};

type Value = string | number | null;
export type TableRows = Record<string, Record<string, Value>[]>;

/** The stores make their tables on first use, which may not have come yet; the others are in migrations/. */
const makeTables = (db: D1) => db.batch([...ALBUM, ...AUDIENCE, ...DATE_INFO, ...DUTIES, ...FOLLOWS, ...LENDING, ...NEWCOMERS, ...NOTICES, ...OFFERS, ...POLLS, ...PRACTICE_LIST, ...REHEARSAL_ASKS, ...BUDDIES, ...FAVOURITES, ...STORIES, ...TAKES, ...TRIPS].map((sql) => db.prepare(sql)));

/** Every row of the backed-up tables, by table. The migrations must have run. */
export async function readTables(db: D1): Promise<TableRows> {
	await makeTables(db);
	const rows = await Promise.all(BACKUP_TABLES.map((table) => db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all<Record<string, Value>>()));
	return Object.fromEntries(BACKUP_TABLES.map((table, i) => [table, rows[i].results]));
}

/** The tables of a backup file, checked: only tables a backup holds, only plain values. Older files have none. */
export function backupTables(backup: unknown): TableRows {
	const tables = (backup as { tables?: unknown } | null)?.tables;
	if (!tables || typeof tables !== 'object') return {};
	const plain = (value: unknown): value is Value => value === null || typeof value === 'string' || typeof value === 'number';
	return Object.fromEntries(
		BACKUP_TABLES.flatMap((table) => {
			const rows = (tables as Record<string, unknown>)[table];
			if (!Array.isArray(rows)) return [];
			return [
				[
					table,
					rows
						.filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !Array.isArray(row))
						.map((row) => Object.fromEntries(Object.entries(row).filter((entry): entry is [string, Value] => plain(entry[1]))))
				]
			];
		})
	);
}

/** Well below the 2 MB D1 takes as one value. */
const CHUNK_CHARS = 400_000;

/** What puts the rows back: each table in `tables` is emptied and filled; the others stay as they are. The migrations must have run. */
export async function restoreStatements(db: D1, tables: TableRows): Promise<D1Statement[]> {
	if (!Object.keys(tables).length) return [];
	await makeTables(db);
	const statements: D1Statement[] = [];
	for (const [table, rows] of Object.entries(tables)) {
		statements.push(db.prepare(`DELETE FROM ${table}`));
		if (!rows.some((row) => Object.keys(row).length)) continue;
		const { results } = await db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all<{ name: string }>();
		// Only columns the file has, so one it doesn't know yet gets its default instead of NULL.
		const columns = results.map(({ name }) => name).filter((name) => rows.some((row) => name in row));
		// One value per chunk, as JSON: thousands of rows would be more statements and values than D1 takes.
		const insert = `INSERT INTO ${table} (${columns.map((name) => `"${name}"`).join(', ')}) SELECT ${columns.map((name) => `json_extract(value, '$."${name}"')`).join(', ')} FROM json_each(?) ORDER BY key`;
		let chunk: string[] = [];
		let size = 0;
		const flush = () => {
			if (chunk.length) statements.push(db.prepare(insert).bind(`[${chunk.join(',')}]`));
			chunk = [];
			size = 0;
		};
		for (const row of rows) {
			const json = JSON.stringify(row);
			if (size + json.length > CHUNK_CHARS) flush();
			chunk.push(json);
			size += json.length;
		}
		flush();
	}
	return statements;
}
