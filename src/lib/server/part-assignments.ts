import { error, fail } from '@sveltejs/kit';
import { countingMembers, normalizeEmail, type AccessList } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { formatDay } from '#lib/events/format.ts';
import { newId } from '#lib/feedback/feedback.ts';
import * as t from '#lib/i18n/texts.ts';
import { instrumentLabel } from '#lib/music/instrument-label.ts';
import { formatInstrument, parseInstruments, playableInstruments, PART_NUMBERS, voiceName } from '#lib/music/my-parts.ts';
import { parseAssigned, assignmentsOf, checkAssignment, forMember, ownPicksAt, type PartAssignment } from '#lib/music/part-assignments.ts';
import { formText } from './feedback.ts';
import { getLibrary, isPastConcert, type Library, type LibraryConcert, type LibraryPiece } from './library.ts';
import { today } from './members.ts';
import { getAccessList } from './repertoire.ts';
import { notSaved } from './not-saved.ts';
import { appendRecords, deleteRows, ensureTab, readTab, refreshAfterWrite, SheetLayoutError } from './sheet-writes.ts';
import { withSheetLock } from './sheet-lock.ts';

/**
 * The "Stimmenzuteilung" editor (#262) on a piece's "Noten" page: the conductor (programmes) or the
 * librarian (pieces) says who plays which part instead of their own, for this piece or every
 * piece, for one concert or always.
 */

export const canAssign = (locals: App.Locals) => locals.access.rights.has('programme.bearbeiten') || locals.access.rights.has('stuecke.bearbeiten');

function requireAssign(locals: App.Locals) {
	if (!canAssign(locals)) error(locals.access.user || locals.auth === 'off' ? 403 : 401, t.messages.noRight);
}

/** The concerts an assignment or a note can be for: coming ones with a row in the sheet, those playing the piece first. */
export function concertChoices(library: Library, piece: LibraryPiece) {
	return library.concerts
		.filter((concert) => concert.sheet && !isPastConcert(concert, library.today))
		.reverse()
		.sort((a, b) => Number(piece.playedAt.includes(b.id)) - Number(piece.playedAt.includes(a.id)))
		.map((concert) => ({ value: concert.sheet!.ref, label: concert.label ? `${concert.title} · ${concert.label.long}` : concert.title }));
}

/** Who can be named: every playable instrument, and the active members by name. */
function whoOptions(library: Library, access: AccessList | null) {
	const members = countingMembers(access?.members ?? [], undefined, library.today)
		.filter((member) => member.name)
		.sort((a, b) => a.name.localeCompare(b.name, config.locale))
		.map((member) => ({ value: member.email, label: member.instrument ? `${member.name} (${member.instrument})` : member.name }));
	return { instruments: playableInstruments(config).map((name) => ({ value: name, label: instrumentLabel(name) })), members };
}

/** "Saxophon", "Anna Beispiel": an assignment's "Wer" as people read it. */
function whoLabel(who: string, access: AccessList | null): string {
	if (forMember({ who })) return access?.membersByEmail.get(normalizeEmail(who))?.name || who;
	const choices = parseInstruments(who, config);
	return choices.length ? choices.map(formatInstrument).join(', ') : who;
}

const partLabel = (part: string) => {
	const choices = parseAssigned(part, config);
	return choices.length ? choices.map(formatInstrument).join(', ') : part;
};

/** The concert titles ("Anlass") a piece is coming up in: where assignments for one concert hold on its page. */
export function comingConcerts(library: Library, piece: LibraryPiece): string[] {
	return piece.playedAt
		.map((id) => library.concertsById.get(id))
		.filter((concert): concert is LibraryConcert => !!concert?.sheet && !isPastConcert(concert, library.today))
		.map((concert) => concert.sheet!.ref);
}

/** The piece's assignments, including those for every piece; those for concerts that are over don't hold any more. */
export function assignmentList(library: Library, piece: LibraryPiece, assignments: PartAssignment[], access: AccessList | null) {
	return assignmentsOf(assignments, piece.sheet?.title ?? piece.title)
		.map((assignment) => {
			const concert = assignment.concert ? library.concertByName(assignment.concert) : undefined;
			return {
				id: assignment.id,
				who: whoLabel(assignment.who, access),
				part: partLabel(assignment.part),
				everyPiece: !assignment.pieceName,
				concert: assignment.concert ? (concert?.title ?? assignment.concert) : undefined,
				by: assignment.by,
				at: /^\d{4}-\d{2}-\d{2}$/.test(assignment.at) ? formatDay(assignment.at, config.locale) : assignment.at,
				past: !!concert && isPastConcert(concert, library.today)
			};
		})
		.filter((assignment) => !assignment.past);
}

/** The parts to give: the piece's numbered voices first ("Stimme 2"), where it has some, then the instruments. */
function partOptions(piece: LibraryPiece) {
	const voice = voiceName(config);
	const numbers = [...new Set((piece.detail?.parts ?? []).flatMap((part) => part.flex?.numbers ?? []))].sort((a, b) => a - b);
	const voices = voice ? numbers.map((n) => formatInstrument({ instrument: voice, numbers: [n] })) : [];
	return [...voices.map((name) => ({ value: name, label: name })), ...playableInstruments(config).map((name) => ({ value: name, label: instrumentLabel(name) }))];
}

/** The piece's assignments and the form for who may change them. */
export function assignmentEditor(library: Library, piece: LibraryPiece, assignments: PartAssignment[], access: AccessList | null, locals: App.Locals) {
	const canWrite = canAssign(locals) && !!piece.sheet;
	return {
		list: assignmentList(library, piece, assignments, access),
		form: canWrite
			? { who: whoOptions(library, access), parts: partOptions(piece), numbers: PART_NUMBERS, concerts: concertChoices(library, piece) }
			: null
	};
}

/** The "addAssignment" action. */
export async function addAssignment(pieceId: string, request: Request, locals: App.Locals) {
	requireAssign(locals);
	const library = await getLibrary();
	const piece = library.piecesById.get(pieceId);
	if (!piece?.sheet) error(404, t.messages.noPiece);
	const data = await request.formData();
	const number = Number(formText(data, 'number'));
	const instrument = formText(data, 'part', 100);
	// "Stimme 2" has its number already.
	const numbered = /\d$/.test(instrument);
	const input = {
		who: formText(data, 'who', 200),
		part: instrument ? formatInstrument({ instrument, numbers: !numbered && PART_NUMBERS.includes(number) ? [number] : [] }) : '',
		concert: formText(data, 'concert', 300)
	};
	const everyPiece = data.get('everyPiece') === 'on';
	const access = await getAccessList();
	const options = whoOptions(library, access);
	const checked = checkAssignment(
		input,
		{ who: [...options.instruments, ...options.members].map((option) => option.value), concerts: concertChoices(library, piece).map((concert) => concert.value) },
		config
	);
	if ('problem' in checked) return fail(400, { assignError: t.partAssignments.problems[checked.problem] });
	try {
		await ensureTab('partAssignments');
		const table = await readTab('partAssignments');
		await appendRecords('partAssignments', table, [
			{
				who: checked.values.who,
				part: checked.values.part,
				piece: everyPiece ? '' : piece.sheet.title,
				concert: checked.values.concert,
				by: locals.access.user?.name ?? '',
				at: today(),
				id: newId()
			}
		]);
		await refreshAfterWrite();
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { assignError: t.partAssignments.notSetUp });
		const { status, message } = notSaved('Saving a part assignment', cause, t.partAssignments.failed);
		return fail(status, { assignError: message });
	}
	return { assignSaved: true };
}

/** The "deleteAssignment" action. */
export async function deleteAssignment(request: Request, locals: App.Locals) {
	requireAssign(locals);
	const id = formText(await request.formData(), 'id', 40);
	try {
		const table = await readTab('partAssignments');
		const row = id ? table.rows.find((r) => r.values.id === id) : undefined;
		if (!row) return fail(409, { assignError: t.partAssignments.gone });
		await deleteRows('partAssignments', table, [row.row]);
		await refreshAfterWrite();
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { assignError: t.partAssignments.notSetUp });
		const { status, message } = notSaved('Deleting a part assignment', cause, t.partAssignments.failed);
		return fail(status, { assignError: message });
	}
	return { assignDeleted: true };
}

/**
 * A member's own pick of their part at a concert (Meine Noten): for one piece, replacing their
 * earlier pick there; without a piece, their picks of every piece there go (the concert's part
 * holds again). `part` empty: no new pick. The conductor's assignments stay as they are.
 */
export async function saveOwnPick(email: string, concert: { title: string; ref: string }, piece: string | undefined, part: string): Promise<void> {
	await withSheetLock(async () => {
		if (part) await ensureTab('partAssignments');
		let table;
		try {
			table = await readTab('partAssignments');
		} catch (cause) {
			// No tab yet and nothing to add: nothing to clear either.
			if (!part && cause instanceof SheetLayoutError) return;
			throw cause;
		}
		const rows = table.rows.map((row) => ({ row: row.row, who: row.values.who, by: row.values.by, pieceName: row.values.piece, concert: row.values.concert }));
		const old = ownPicksAt(rows, email, [concert.ref, concert.title], piece);
		if (old.length) await deleteRows('partAssignments', table, old.map((row) => row.row));
		if (part) {
			// Read again after deleting: the rows moved up.
			const fresh = old.length ? await readTab('partAssignments') : table;
			await appendRecords('partAssignments', fresh, [
				{ who: normalizeEmail(email), part, piece: piece ?? '', concert: concert.ref, by: t.partAssignments.ownPick, at: today(), id: newId() }
			]);
		}
	});
	await refreshAfterWrite();
}
