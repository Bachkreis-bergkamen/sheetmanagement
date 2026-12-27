import { normalizeEmail, type AccessList } from '#lib/access/access.ts';
import { config, type OrchestraConfig } from '#lib/config/index.ts';
import { forEachOrchestra } from '#lib/music/flex-tables.ts';
import { playsFlex, parseInstruments, sharedPartsFor, voiceName } from '#lib/music/my-parts.ts';
import { pieceNews, type PieceNews } from '#lib/music/recent.ts';
import type { PieceDetail } from '#lib/music/types.ts';
import type { Library } from './library.ts';
import { getAccessList, getMusicConfig } from './repertoire.ts';

/** The instruments whose parts are the member's: their own, those they share ("Streicher") and numbered voices ("Stimme"), where they play one. */
export function playedBy(locals: App.Locals, access: AccessList | null, music: OrchestraConfig): Set<string> {
	const email = locals.access.user ? normalizeEmail(locals.access.user.email) : null;
	const member = email ? access?.membersByEmail.get(email) : undefined;
	const tables = forEachOrchestra(music, member?.orchestras ?? []);
	return new Set(parseInstruments(member?.instrument ?? '', config).flatMap((choice) => [choice.instrument, ...sharedPartsFor(choice.instrument, config), ...(tables.some((table) => playsFlex(choice.instrument, table)) ? [voiceName(config)!] : [])]));
}

export interface NewInArchive {
	id: string;
	title: string;
	news: PieceNews;
}

/** How many the start page shows, and how far back it looks. */
const HOME_PIECES = 3;
const HOME_DAYS = 14;

/**
 * "Neu im Archiv" on the start page: the pieces with music put in Drive in the last two weeks,
 * those with a new part for the member first, then the newest.
 */
export async function homeNews(library: Library, locals: App.Locals, now = Date.now()): Promise<{ pieces: NewInArchive[] }> {
	if (!library.catalog.ok) return { pieces: [] };
	const [access, music] = await Promise.all([getAccessList().catch(() => null), getMusicConfig()]);
	const played = playedBy(locals, access, music);
	// The library's pieces, not the catalog's: their titles as corrected in the sheet (#430).
	return { pieces: pickHomeNews(library.pieces, played, now) };
}

export function pickHomeNews(
	pieces: readonly { id: string; title: string; detail?: Pick<PieceDetail, 'parts'> }[],
	played: ReadonlySet<string>,
	now: number
): NewInArchive[] {
	const found = pieces.flatMap((piece) => {
		const news = piece.detail && pieceNews(piece.detail.parts, now, played, HOME_DAYS);
		return news ? [{ id: piece.id, title: piece.title, news }] : [];
	});
	const mine = (item: NewInArchive) => item.news.parts.some((part) => part.mine);
	return found.sort((a, b) => Number(mine(b)) - Number(mine(a)) || b.news.at.localeCompare(a.news.at)).slice(0, HOME_PIECES);
}
