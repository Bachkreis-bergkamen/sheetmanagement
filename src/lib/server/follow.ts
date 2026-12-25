import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { audioParts, audioUrl } from '#lib/music/listen.ts';
import { parseFollow, youtubeKey, type Follow } from '#lib/practice/follow.ts';
import { getCatalog } from './catalog.ts';
import type { D1 } from './db/sql.ts';
import { getStore } from './db/index.ts';
import { isDemo } from './env.ts';
import { MemoryFollowStore, SqlFollowStore, type FollowStore } from './follow-store.ts';
import { getLibrary } from './library.ts';
import { perDatabase } from './polls-store.ts';
import { archivePart } from './practice.ts';

/** The bar that follows a Hörbeispiel through a part (practice/follow.ts), as members tapped it. */

let demo: MemoryFollowStore | null = null;
const sql = perDatabase((db) => new SqlFollowStore(db));

async function followStore(): Promise<FollowStore | null> {
	if (isDemo()) return (demo ??= new MemoryFollowStore());
	const db = (env as { DB?: D1 }).DB;
	return db ? sql(db) : null;
}

export function resetDemoFollows() {
	demo = null;
}

/** The part's follows by recording; none when they can't be read, the viewer works without. */
export async function followsOf(file: string): Promise<Record<string, Follow>> {
	try {
		return (await (await followStore())?.of(file)) ?? {};
	} catch (cause) {
		console.error('Reading the follows failed:', cause);
		return {};
	}
}

/** Saves per member and minute; tapping a piece takes minutes. */
const PER_MINUTE = 10;

/**
 * Keeps the lines a member tapped: `{ file, recording, follow }`, for a PDF of the archive and one
 * of its piece's recordings. Any member may, as with the parts' other upkeep; it replaces what was there.
 */
export async function saveFollow(locals: App.Locals, body: unknown): Promise<void> {
	const user = locals.access.user;
	if (locals.auth !== 'on' || !user || !locals.access.member) error(403, t.messages.signInFirst);
	const { file, recording, follow } = (body ?? {}) as Record<string, unknown>;
	const read = parseFollow(follow);
	if (typeof file !== 'string' || typeof recording !== 'string' || !read) error(400);

	const [catalog, library] = await Promise.all([getCatalog(), getLibrary()]);
	if (!catalog.ok) error(503, t.messages.archiveUnavailable);
	const found = archivePart(catalog.catalog, file);
	if (!found) error(404, t.messages.noFile);
	const videos = library.piecesById.get(found.piece.id)?.sheet?.recordings ?? [];
	const known = [...videos.filter((each) => each.youtube).map(youtubeKey), ...audioParts(found.piece.parts).map((part) => audioUrl(part.id))];
	if (!known.includes(recording)) error(404, t.messages.noFile);

	if ((await getStore().hit(`follow:${normalizeEmail(user.email)}`, 1)) > PER_MINUTE) error(429);
	const store = await followStore();
	if (!store) error(503);
	await store.save(file, recording, read);
}
