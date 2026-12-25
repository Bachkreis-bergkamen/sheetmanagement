import * as t from '#lib/i18n/texts.ts';
import { readState, recordIn, stringsIn, writeState } from '../app-state.ts';
import { allData } from '../data-transfer.ts';
import type { D1 } from '../db/sql.ts';
import { appEnv, isDemo } from '../env.ts';
import type { JobResult } from '../jobs/index.ts';
import { channels, channelsSetUp, deliver } from '../jobs/deliver.ts';
import { maintainers } from '../maintainers.ts';
import { today } from '../members.ts';
import { keyBytes, sealBox } from './box.ts';
import { CONTENTS, type Contents } from './contents.ts';
import { sourceFiles, type SourceFile } from './sources.ts';
import { outsideStorage, sha256, type OutsideStorage, type StorageSettings } from './storage.ts';

/**
 * A copy of the data, the scans and the photos outside Google and Cloudflare (#639), encrypted
 * for a recovery key the app doesn't have. Off until its settings (COPY_…) are made; what it takes
 * is in docs/wiki/Admins.md. A round starts every 30 days and copies only what changed, a few
 * files per call of the trigger, so the first one takes days. The data and the list of contents
 * go last: the copy can be restored as of the last round that ended.
 */

const DAY = 24 * 60 * 60 * 1000;
export const ROUND_EVERY_DAYS = 30;
export const REMIND_AFTER_DAYS = 40;
/** Deleted here, still in the copy for this long: two rounds, so a mistake can be noticed. */
const KEEP_GONE_DAYS = 60;
/** The data as it was at the last rounds. */
const DATA_KEPT = 3;
/** Per call: well under the free plan's 50 requests and the Worker's 128 MB. */
const FILES_PER_RUN = 12;
const BYTES_PER_RUN = 32 * 1024 * 1024;
export const PIECE_BYTES = 8 * 1024 * 1024;

const STATE_KEY = 'outside-copy';

interface CopyState {
	/** Where the copy goes; another place starts from nothing. */
	target: string;
	/** Of the round under way, else null. */
	startedAt: number | null;
	/** When the last whole round began and ended. */
	lastStart: number | null;
	finishedAt: number | null;
	/** Since when there should be a copy: the reminder counts from here before the first one. */
	since: number;
	files: number;
	/** The maintainers know that it's overdue. */
	told: boolean;
	/** The boxes with the data, newest first. */
	data: string[];
}

interface Row {
	id: string;
	version: string;
	name: string;
	path: string;
	pieces: number;
	bytes: number;
	gone_at: number | null;
}

const NAMES = ['COPY_URL', 'COPY_KEY_ID', 'COPY_KEY_SECRET', 'COPY_PUBLIC_KEY'] as const;

type Settings = { on: false; problem?: string } | { on: true; storage: StorageSettings; publicKey: string };

/** Off without any setting; with only some of them, or a wrong one, it says so. */
export function copySettings(): Settings {
	const env = appEnv();
	const value = (name: (typeof NAMES)[number]) => env[name]?.trim() ?? '';
	const missing = NAMES.filter((name) => !value(name));
	if (isDemo() || missing.length === NAMES.length) return { on: false };
	if (missing.length) return { on: false, problem: t.outsideCopy.missing(missing.join(', ')) };
	if (!keyBytes(value('COPY_PUBLIC_KEY'))) return { on: false, problem: t.outsideCopy.badKey };
	const url = value('COPY_URL');
	if (!URL.canParse(url) || new URL(url).protocol !== 'https:' || new URL(url).pathname === '/') return { on: false, problem: t.outsideCopy.badUrl };
	return {
		on: true,
		storage: { url, region: env.COPY_REGION?.trim() || 'us-east-1', keyId: value('COPY_KEY_ID'), secret: value('COPY_KEY_SECRET') },
		publicKey: value('COPY_PUBLIC_KEY')
	};
}

const readCopyState = (): Promise<CopyState | null> =>
	readState(STATE_KEY, (kept) => {
		const { target, startedAt, lastStart, finishedAt, since, files, told, data } = recordIn<unknown>(kept);
		if (typeof target !== 'string' || typeof since !== 'number') return null;
		const time = (value: unknown) => (typeof value === 'number' ? value : null);
		return { target, since, startedAt: time(startedAt), lastStart: time(lastStart), finishedAt: time(finishedAt), files: time(files) ?? 0, told: told === true, data: stringsIn(data) };
	});

/** For the status page: when the last copy ended, and whether it's overdue. */
export async function copyStatus(now = Date.now()): Promise<{ finishedAt: number | null; files: number; overdue: boolean; underWay: boolean } | null> {
	const state = await readCopyState();
	return state && { finishedAt: state.finishedAt, files: state.files, underWay: state.startedAt !== null, overdue: isOverdue(state, now) };
}

const isOverdue = (state: CopyState, now: number) => now - (state.finishedAt ?? state.since) > REMIND_AFTER_DAYS * DAY;

/** The next step of the copy; `tools` are for the tests. */
export async function copyOutside(now = Date.now(), tools: { storage?: OutsideStorage; files?: () => Promise<SourceFile[]> } = {}): Promise<JobResult> {
	const settings = copySettings();
	if (!settings.on) return { ok: !settings.problem, summary: settings.problem ?? t.outsideCopy.off };
	const db = appEnv().DB;
	if (!db) return { ok: false, summary: t.outsideCopy.noDatabase };
	const storage = tools.storage ?? outsideStorage(settings.storage);

	// The place and the key: with either new, nothing copied before is of use.
	const target = await sha256(`${settings.storage.url} ${settings.publicKey}`);
	let state = await readCopyState();
	if (state?.target !== target) {
		await db.prepare('DELETE FROM outside_copy').run();
		state = { target, startedAt: null, lastStart: null, finishedAt: null, since: now, files: 0, told: false, data: [] };
		await writeState(STATE_KEY, state);
	}
	// Before the work, so a copy that fails every time is told too.
	if (isOverdue(state, now) && !state.told) {
		await remind(state);
		state.told = true;
		await writeState(STATE_KEY, state);
	}
	if (state.startedAt === null) {
		if (state.lastStart !== null && now - state.lastStart < ROUND_EVERY_DAYS * DAY) return { ok: true, summary: t.outsideCopy.upToDate(state.files) };
		state.startedAt = now;
		await writeState(STATE_KEY, state);
	}

	const wanted = await (tools.files ?? sourceFiles)();
	const rows = new Map((await db.prepare('SELECT * FROM outside_copy').all<Row>()).results.map((row) => [row.id, row]));
	const todo = wanted.filter((file) => rows.get(file.id)?.version !== file.version);
	const { copied, vanished, left } = await copySome(todo, rows, { db, storage, publicKey: settings.publicKey });
	if (left) return { ok: true, summary: t.outsideCopy.goesOn(copied, left) };

	// Everything is there: what is gone here, then the data and the list of contents.
	const there = new Set(wanted.filter(({ id }) => !vanished.has(id)).map(({ id }) => id));
	await clearGone(db, storage, there, now);
	// A renamed folder changes the way to a file, not the file.
	const moved = wanted.filter((file) => rows.has(file.id) && rows.get(file.id)?.path !== file.path);
	if (moved.length) await db.batch(moved.map((file) => db.prepare('UPDATE outside_copy SET path = ? WHERE id = ?').bind(file.path, file.id)));
	const { results: kept } = await db.prepare('SELECT * FROM outside_copy ORDER BY path, id').all<Row>();
	const dataName = `daten-${today()}.box`;
	const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
	const at = new Date(now).toISOString();
	await storage.put(dataName, await sealBox(json({ exportedAt: at, ...(await allData()) }), dataName, settings.publicKey));
	const contents: Contents = { version: 1, at, data: dataName, files: kept.map(({ path, name, pieces, bytes }) => ({ path, name, pieces, bytes })) };
	await storage.put(CONTENTS, await sealBox(json(contents), CONTENTS, settings.publicKey));

	const data = [dataName, ...state.data.filter((name) => name !== dataName)];
	for (const old of data.slice(DATA_KEPT)) await storage.remove(old);
	await writeState(STATE_KEY, { ...state, lastStart: state.startedAt, startedAt: null, finishedAt: now, files: kept.length, told: false, data: data.slice(0, DATA_KEPT) } satisfies CopyState);
	return { ok: true, summary: t.outsideCopy.done(kept.length) };
}

interface Place {
	db: D1;
	storage: OutsideStorage;
	publicKey: string;
}

/** Copies files until this call's share is done; `left` is what the next ones have to do. */
async function copySome(todo: SourceFile[], rows: Map<string, Row>, place: Place) {
	const vanished = new Set<string>();
	let copied = 0;
	let bytes = 0;
	for (const [i, file] of todo.entries()) {
		// At least one file per call, however big; the share only stops further ones.
		if (i && (i >= FILES_PER_RUN || bytes + file.bytes > BYTES_PER_RUN)) return { copied, vanished, left: todo.length - i };
		if (await copyFile(file, rows.get(file.id), place)) copied++;
		else vanished.add(file.id);
		bytes += file.bytes;
	}
	return { copied, vanished, left: 0 };
}

const boxNames = ({ name, pieces }: Pick<Row, 'name' | 'pieces'>) => Array.from({ length: pieces }, (_, i) => `${name}.${i}`);

/** In pieces, so a big file fits into the Worker's memory; false when it's gone here. */
async function copyFile(file: SourceFile, before: Row | undefined, { db, storage, publicKey }: Place): Promise<boolean> {
	// A photo's id opens it on the website, so the storage gets to see only a hash.
	const name = `dateien/${(await sha256(`${file.id} ${file.version}`)).slice(0, 40)}`;
	const pieces = Math.ceil(file.bytes / PIECE_BYTES);
	let bytes = 0;
	for (let i = 0; i < pieces; i++) {
		const content = await file.read(i * PIECE_BYTES, Math.min(PIECE_BYTES, file.bytes - i * PIECE_BYTES));
		if (!content) return false;
		bytes += content.length;
		const box = `${name}.${i}`;
		await storage.put(box, await sealBox(content, box, publicKey));
	}
	await db
		.prepare('INSERT OR REPLACE INTO outside_copy (id, version, name, path, pieces, bytes, gone_at) VALUES (?, ?, ?, ?, ?, ?, NULL)')
		.bind(file.id, file.version, name, file.path, pieces, bytes)
		.run();
	// The version before, once the new one is there. Left behind if this fails: a few forgotten bytes, no gap in the copy.
	if (before && before.name !== name) for (const box of boxNames(before)) await storage.remove(box);
	return true;
}

/** Notes what is no longer here, and takes it out of the copy after a while. */
async function clearGone(db: D1, storage: OutsideStorage, there: Set<string>, now: number) {
	const { results } = await db.prepare('SELECT * FROM outside_copy').all<Row>();
	const mark = (id: string, at: number | null) => db.prepare('UPDATE outside_copy SET gone_at = ? WHERE id = ?').bind(at, id);
	const marks = results.flatMap((row) => (there.has(row.id) ? (row.gone_at === null ? [] : [mark(row.id, null)]) : row.gone_at === null ? [mark(row.id, now)] : []));
	if (marks.length) await db.batch(marks);
	// A few per round; the rest goes with the next one.
	const over = results.filter((row) => !there.has(row.id) && row.gone_at !== null && now - row.gone_at > KEEP_GONE_DAYS * DAY).slice(0, FILES_PER_RUN);
	for (const row of over) {
		for (const box of boxNames(row)) await storage.remove(box);
		await db.prepare('DELETE FROM outside_copy WHERE id = ?').bind(row.id).run();
	}
}

async function remind(state: CopyState) {
	const ways = await channels();
	if (!channelsSetUp(ways)) return;
	const notice = { title: t.outsideCopy.overdueTitle, body: state.finishedAt ? t.outsideCopy.overdue(REMIND_AFTER_DAYS) : t.outsideCopy.overdueFirst(REMIND_AFTER_DAYS), url: '/einstellungen/status', tag: 'outside-copy' };
	await Promise.all(maintainers().map((who) => deliver(who, notice, ways)));
}
