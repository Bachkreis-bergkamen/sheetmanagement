import { normalizeEmail, playsIn, type Member } from '#lib/access/access.ts';
import { config, type OrchestraConfig } from '#lib/config/index.ts';
import type { Glyph } from '#lib/music/instrument-glyph.ts';
import { partGlyph } from '#lib/music/instrument-glyph.ts';
import { standInParts } from '#lib/music/instrumentation.ts';
import { forOrchestra } from '#lib/music/flex-tables.ts';
import { matchParts, parseInstruments, playedParts, playingAt, type InstrumentChoice } from '#lib/music/my-parts.ts';
import { pickedAt, type PartAssignment } from '#lib/music/part-assignments.ts';
import type { Signups } from '#lib/signups/signups.ts';
import { currentRehearsalNote, type RehearsalNote } from '#lib/notes/rehearsal-notes.ts';
import { isPastConcert, orchestraOf, type Library, type LibraryConcert, type ProgramItem } from '#lib/server/library.ts';

const PDF = 'application/pdf';

/** What the member plays of a concert: with several orchestras, only their own orchestras' programmes. */
export function programFor(concert: LibraryConcert | undefined, member: Member | undefined): ProgramItem[] {
	const program = concert?.program ?? [];
	return member && (concert?.orchestras.length ?? 0) > 1 ? program.filter((item) => playsIn(member, item.orchestra)) : program;
}

/**
 * The concerts to show on "Meine Noten", one below the other: every upcoming one of the member's
 * orchestras, soonest first, and one asked for in the URL on top. `focus` is where the page
 * starts: the one asked for, else the next one with a programme.
 */
export function pickConcerts(concerts: LibraryConcert[], today: string, wanted: string | null, member: Member | undefined) {
	const upcoming = concerts
		.filter((concert) => !isPastConcert(concert, today) && (!member || playsIn(member, concert.orchestra)))
		.reverse();
	const asked = wanted ? concerts.find((c) => c.id === wanted) : undefined;
	const shown = asked && !upcoming.includes(asked) ? [asked, ...upcoming] : upcoming;
	const focus = asked ?? upcoming.find((c) => programFor(c, member).length) ?? upcoming[0];
	return { shown, focus };
}

/**
 * The member's last concert with a programme for them, for the weeks between two seasons: until
 * the next one has a programme, "Meine Noten" keeps showing these parts instead of nothing.
 */
export function lastConcert(concerts: LibraryConcert[], today: string, member: Member | undefined): LibraryConcert | undefined {
	// Newest first, as the library keeps them; one without a date sorts last and may be anything.
	return concerts.find(
		(concert) => !!concert.date && isPastConcert(concert, today) && (!member || playsIn(member, concert.orchestra)) && programFor(concert, member).length > 0
	);
}

/**
 * The concerts a member practises for now: those ahead with a programme for them, soonest first,
 * and between two seasons the last one, as on "Meine Noten".
 */
export function practisedConcerts(library: Library, member: Member | undefined): LibraryConcert[] {
	const ahead = pickConcerts(library.concerts, library.today, null, member).shown.filter((concert) => programFor(concert, member).length);
	const last = ahead.length ? undefined : lastConcert(library.concerts, library.today, member);
	return last ? [last] : ahead;
}

/**
 * The part a member gave with their answer to a date ("Geige II"), from the first of these
 * dates that has one: a rehearsal's own answer, then its concert's. None: what they play anyway.
 */
export function saidAt(signups: Signups | null | undefined, email: string | undefined, eventIds: (string | undefined)[]): InstrumentChoice[] {
	if (!signups || !email) return [];
	const who = normalizeEmail(email);
	for (const id of eventIds) {
		const answer = id ? signups.byEvent.get(id)?.find((signup) => signup.email === who) : undefined;
		const said = answer ? parseInstruments(answer.instrument, config) : [];
		if (said.length) return said;
	}
	return [];
}

/**
 * What the last rehearsal for a concert left to practise and to expect (#145), for the concert
 * mode (#251). Only rehearsals of the member's orchestras; none once a newer one had no note.
 */
export function lastNoteFor(library: Library, concertId: string | undefined, notes: Map<string, RehearsalNote>, member: Member | undefined) {
	if (!concertId || !library.schedule.ok) return null;
	const rehearsals = library.schedule.events.filter(
		(event) => (event.type === 'probe' || event.type === 'generalprobe') && event.concertId === concertId && (!member || playsIn(member, orchestraOf(library, event)))
	);
	const last = currentRehearsalNote(rehearsals, notes);
	if (!last || !(last.note.practise || last.note.next)) return null;
	return { date: last.event.date.long, practise: last.note.practise, next: last.note.next };
}

/** A part kept on the device ahead of time, with what "Meine Noten" shows of it offline. */
export interface UpcomingPart {
	id: string;
	label: string;
	piece: string;
	pieceId: string;
	glyph: Glyph;
}

/**
 * The member's PDF parts for their next `count` concerts with a programme (between two seasons the
 * last one's), as "Meine Noten" lists them: their own parts and the shared ones they may play from, or the part assigned to them (#262),
 * and where they have none, the ones that can stand in (#548).
 * The service worker keeps these on the device, so the next rehearsals work without a connection.
 */
export function upcomingParts(
	library: Library,
	member: Member,
	music: OrchestraConfig,
	assignments: PartAssignment[],
	count = 2,
	signups?: Signups | null
): UpcomingPart[] {
	return partsAt(practisedConcerts(library, member).slice(0, count), library, member, music, assignments, signups);
}

/** The member's PDF parts at these concerts in the order of the programmes, each file once. */
function partsAt(concerts: LibraryConcert[], library: Library, member: Member, music: OrchestraConfig, assignments: PartAssignment[], signups?: Signups | null): UpcomingPart[] {
	const own = parseInstruments(member.instrument ?? '', config);
	if (!own.length) return [];
	const found = new Map<string, UpcomingPart>();
	for (const concert of concerts) {
		// Only the part they play there, once they said which (Geige II of Geige I & II).
		const choices = playingAt(own, saidAt(signups, member.email, [concert.id]));
		for (const item of programFor(concert, member)) {
			const piece = item.pieceId ? library.piecesById.get(item.pieceId) : undefined;
			if (!piece?.detail) continue;
			const parts = playedParts(piece.detail, item.movements, item.sections);
			// With the table of the orchestra they play this piece in.
			const table = forOrchestra(music, item.orchestra ?? concert.orchestra, member.orchestras);
			const { choices: played } = pickedAt(
				{ email: member.email, choices },
				assignments,
				{ piece: piece.sheet?.title ?? item.title, concerts: concert.sheet ? [concert.sheet.title, concert.sheet.ref] : [] },
				config
			);
			for (const choice of played) {
				const match = matchParts(parts, choice, table);
				for (const part of [...match.own, ...match.shared, ...standInParts(parts, choice, table, piece.sheet?.instrumentation)]) {
					if (part.mimeType !== PDF || part.status === 'missing' || found.has(part.id)) continue;
					found.set(part.id, { id: part.id, label: part.label, piece: item.title, pieceId: piece.id, glyph: partGlyph(part) });
				}
			}
		}
	}
	return [...found.values()];
}

/** A part one tap away from the one that's open. */
export interface NeighbourPart {
	id: string;
	label: string;
	piece: string;
}

/**
 * The member's parts of the pieces before and after an open one on the programme, so a practice
 * session goes from piece to piece without the way back over "Meine Noten". By the first concert
 * the open part is played at; pieces without a part of theirs are passed over. With several parts
 * in a piece, the one named like the open one ("Geige II"), else the first.
 */
export function neighbourParts(
	fileId: string,
	library: Library,
	member: Member,
	music: OrchestraConfig,
	assignments: PartAssignment[],
	signups?: Signups | null
): { previous: NeighbourPart | null; next: NeighbourPart | null } {
	for (const concert of practisedConcerts(library, member)) {
		const parts = partsAt([concert], library, member, music, assignments, signups);
		const open = parts.find((part) => part.id === fileId);
		if (!open) continue;
		const pieces = [...new Set(parts.map((part) => part.pieceId))];
		const at = pieces.indexOf(open.pieceId);
		const partIn = (pieceId: string | undefined): NeighbourPart | null => {
			const there = parts.filter((part) => part.pieceId === pieceId);
			const part = there.find((each) => each.label === open.label) ?? there[0];
			return part ? { id: part.id, label: part.label, piece: part.piece } : null;
		};
		return { previous: partIn(pieces[at - 1]), next: partIn(pieces[at + 1]) };
	}
	return { previous: null, next: null };
}
