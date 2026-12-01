import type { Part } from './types.ts';

/**
 * What's new in the archive: the parts put in Drive lately (by their createdTime), so members
 * and the Notenwart notice a new piece or a part that was missing and is there now. A part
 * replaced with a better scan keeps its file and so isn't new; a placeholder (FEHLT) never is.
 */

/** How far back the archive's "Neu" looks. */
export const RECENT_DAYS = 30;
/** On a first visit, what counts as new since the last one. */
export const FIRST_VISIT_DAYS = 14;
const DAY_MS = 86_400_000;

export interface RecentPart {
	/** "Klarinette I in B", with its movement when the piece has several ("Horn in F · 2. Satz"). */
	label: string;
	at: string;
	/** For one of the member's instruments. */
	mine: boolean;
}

export interface PieceNews {
	/** The newest addition. */
	at: string;
	/** All its music arrived lately: the piece itself is new, not just some parts. */
	newPiece: boolean;
	/** The movement all of it is in, when a piece kept by movements got one ("4. Satz"). */
	section?: string;
	/** Newest first. */
	parts: RecentPart[];
}

type NewsPart = Pick<Part, 'label' | 'status' | 'addedAt' | 'instruments'> & { subfolder?: string };

/**
 * What of a piece arrived in the last `days`; undefined when nothing did, or Drive's times
 * aren't known yet (an index from before they were read).
 */
export function pieceNews(parts: readonly NewsPart[], now: number, played: ReadonlySet<string>, days = RECENT_DAYS): PieceNews | undefined {
	const since = now - days * DAY_MS;
	const music = parts.filter((part) => part.status !== 'missing');
	const recent = music.filter((part) => part.addedAt && Date.parse(part.addedAt) >= since);
	if (!recent.length) return undefined;
	// One movement scanned at last: named once, not after each of its parts.
	const section = recent[0].subfolder && recent.every((part) => part.subfolder === recent[0].subfolder) ? recent[0].subfolder : undefined;
	const seen = new Set<string>();
	const listed: RecentPart[] = [];
	for (const part of [...recent].sort((a, b) => b.addedAt!.localeCompare(a.addedAt!))) {
		const label = part.subfolder && !section ? `${part.label} · ${part.subfolder}` : part.label;
		if (seen.has(label)) continue;
		seen.add(label);
		listed.push({ label, at: part.addedAt!, mine: part.instruments.some((name) => played.has(name)) });
	}
	const newPiece = recent.length === music.length;
	return { at: listed[0].at, newPiece, ...(section && !newPiece ? { section } : {}), parts: listed };
}

export type Period = 'week' | 'lastWeek' | 'earlier';

/** For grouping the newest first: the last seven days, the seven before, the rest of the window. */
export function periodOf(at: string, now: number): Period {
	const days = (now - Date.parse(at)) / DAY_MS;
	return days < 7 ? 'week' : days < 14 ? 'lastWeek' : 'earlier';
}

/**
 * The heading a piece goes under in a newest-first list: its period, or `none` when nothing of
 * it is new. Other filters OR-ed with a "Neu" one let such pieces in too, and they're not
 * "two to four weeks" old (#426).
 */
export function newsPeriod(news: Pick<PieceNews, 'at'> | undefined, now: number): Period | 'none' {
	return news ? periodOf(news.at, now) : 'none';
}

/**
 * Since when things count as new for this visitor: the last visit before this one, kept in
 * the browser. Within one visit (`session`) it stays put, so the marks don't vanish on
 * coming back from a piece. Returns the moment, and what to keep for the next visit.
 *
 * What's kept is when the list shown was taken from Drive (`asOf`, the index's time), not the
 * visit's: the index catches up every few minutes, and a part uploaded just before a visit but
 * indexed after it would otherwise be older than the next visit's `since` and never marked (#428).
 */
export function newSince(
	kept: { lastVisit?: string | null; session?: string | null },
	now: number,
	asOf?: string
): { since: number; lastVisit: string; session: string } {
	const valid = (value?: string | null) => (value && Number.isFinite(Date.parse(value)) ? value : undefined);
	const since = valid(kept.session) ?? valid(kept.lastVisit) ?? new Date(now - FIRST_VISIT_DAYS * DAY_MS).toISOString();
	const taken = valid(asOf) ? Math.min(Date.parse(asOf!), now) : now;
	return { since: Date.parse(since), lastVisit: new Date(taken).toISOString(), session: since };
}
