import type { Member } from '#lib/access/access.ts';
import type { OrchestraConfig } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { forOrchestra } from '#lib/music/flex-tables.ts';
import { askedDates, orchestraOf, type Library } from './library.ts';
import { lastNoteFor } from './my-concerts.ts';
import { rehearsalOf } from './my-parts-page/rehearsal.ts';
import { listedPieces } from './practice-list.ts';
import { getRehearsalNotes } from './repertoire.ts';

/** More pieces than this are one tap away on "Meine Noten". */
const SHOWN = 6;

/**
 * "Für die Probe am Donnerstag" in the Übebereich: the pieces the member's next rehearsal is
 * about, each leading to their own part, and what the last rehearsal left to practise. Null
 * without a rehearsal ahead, or when nothing is known about what it plays.
 */
export async function nextRehearsalPieces(library: Library, locals: App.Locals, member: Member, listed: readonly string[], music: OrchestraConfig) {
	if (!library.schedule.ok) return null;
	const asked = await askedDates(library, locals);
	const next = library.schedule.events.find((event) => (event.type === 'probe' || event.type === 'generalprobe') && !event.past && asked(event));
	const [rehearsal, notes] = await Promise.all([rehearsalOf(library, next?.id ?? null, member), getRehearsalNotes()]);
	if (!next || !rehearsal) return null;
	const ids = [...new Set(rehearsal.items.flatMap((item) => item.pieceId ?? []))];
	const pieces = listedPieces(library, ids, member.instrument ?? '', forOrchestra(music, orchestraOf(library, next), member.orchestras)).map((piece) => ({ ...piece, listed: listed.includes(piece.id) }));
	if (!pieces.length) return null;
	return {
		// "Donnerstag" from "Donnerstag, 31. Dezember 2026".
		day: next.date.long.split(',')[0],
		when: t.concerts.relative(next.daysUntil),
		/** Without a plan these are the concert's whole programme. */
		planned: !rehearsal.note,
		href: `/meine-noten?probe=${encodeURIComponent(next.id)}`,
		practise: lastNoteFor(library, rehearsal.concertId, notes.byEvent, member)?.practise || null,
		pieces: pieces.slice(0, SHOWN),
		more: Math.max(0, pieces.length - SHOWN)
	};
}
