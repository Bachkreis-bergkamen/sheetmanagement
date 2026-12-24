import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { config, type OrchestraConfig } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { matchParts, parseInstruments, playedParts } from '#lib/music/my-parts.ts';
import type { D1 } from './db/sql.ts';
import { DEMO_MEMBER } from './demo/data.ts';
import { isDemo, isOn } from './env.ts';
import { feedbackUser } from './feedback.ts';
import { getLibrary, type Library } from './library.ts';
import { notSaved } from './not-saved.ts';
import { perDatabase } from './polls-store.ts';
import { MemoryPracticeListStore, SqlPracticeListStore, type PracticeListStore } from './practice-list-store.ts';

/**
 * The practice list (#603): the pieces a member marked on "Meine Noten" to work on, shown on top
 * of the Übebereich. Private like all practising: read for the member alone. It belongs to the
 * Übebereich and is off with it.
 */

let demo: Promise<MemoryPracticeListStore> | null = null;
const sql = perDatabase((db) => new SqlPracticeListStore(db));

export async function practiceListStore(): Promise<PracticeListStore | null> {
	if (isDemo()) return (demo ??= demoList());
	const db = (env as { DB?: D1 }).DB;
	return db ? sql(db) : null;
}

/** Back to the sample list, with the rest of the demo. */
export function resetDemoPracticeList() {
	demo = null;
}

async function demoList() {
	const store = new MemoryPracticeListStore();
	await store.set(DEMO_MEMBER.email, 'demo-egmont', true);
	return store;
}

/** The signed-in member's pieces, by id; null when they have no list (not signed in, or the Übebereich is off). */
export async function practiceListOf(locals: App.Locals): Promise<string[] | null> {
	const user = feedbackUser(locals);
	if (!user || !isOn('drills')) return null;
	try {
		return (await (await practiceListStore())?.of(normalizeEmail(user.email))) ?? null;
	} catch (cause) {
		// The pages work without it.
		console.error('Reading the practice list failed:', cause);
		return null;
	}
}

/** For "Meine Daten herunterladen": the pieces by name, one gone from the archive by its id. Also while the Übebereich is off. */
export async function myPracticeList(email: string): Promise<string[]> {
	const ids = (await (await practiceListStore())?.of(email)) ?? [];
	if (!ids.length) return [];
	const library = await getLibrary();
	return ids.map((id) => library.piecesById.get(id)?.title ?? id);
}

/**
 * The list with each piece's name and where a tap goes: the member's own part in the practice
 * viewer, or the piece's page when there is none. Pieces no longer in the archive drop out.
 */
export function listedPieces(library: Pick<Library, 'piecesById'>, ids: readonly string[], instrument: string, music: OrchestraConfig) {
	const choices = parseInstruments(instrument, config);
	return ids.flatMap((id) => {
		const piece = library.piecesById.get(id);
		if (!piece) return [];
		const parts = piece.detail ? playedParts(piece.detail) : [];
		const mine = choices
			.flatMap((choice) => {
				const { own, shared } = matchParts(parts, choice, music);
				return own.length ? own : shared;
			})
			.find((part) => part.mimeType === 'application/pdf' && part.status === 'ok');
		return [{ id, title: piece.title, part: mine?.label ?? null, href: mine ? `/ueben/${encodeURIComponent(mine.id)}` : `/stuecke/${encodeURIComponent(id)}` }];
	});
}

/** The button on "Meine Noten" and "Sitzt" in the Übebereich: `stueck` goes on the list, or off without `an`. */
export async function savePracticeList(locals: App.Locals, request: Request) {
	const user = feedbackUser(locals);
	if (!user) return fail(403, { listError: t.signups.signInNeeded });
	const data = await request.formData();
	const pieceId = String(data.get('stueck') ?? '');
	const on = data.has('an');
	const store = isOn('drills') ? await practiceListStore() : null;
	// Taking a piece off works even when it's gone from the archive.
	if (!store || (on && !(await getLibrary()).piecesById.has(pieceId))) return fail(404, { listError: t.messages.noPiece });
	try {
		await store.set(normalizeEmail(user.email), pieceId, on);
	} catch (cause) {
		const { status, message } = notSaved('Saving the practice list', cause, t.practiceList.failed);
		return fail(status, { listError: message });
	}
	return { listed: on };
}
