import { error } from '@sveltejs/kit';
import { isActiveReport, REPORT_KINDS, type ReportKind } from '#lib/feedback/feedback.ts';
import { config } from '#lib/config/index.ts';
import { normalizeEmail } from '#lib/access/access.ts';
import { commonInstruments, matchParts, parseInstruments, playableInstruments, playedParts } from '#lib/music/my-parts.ts';
import { feedbackUser } from '#lib/server/feedback.ts';
import { features } from '#lib/server/env.ts';
import { getAccessList, getFeedback, getLoans, getMusicConfig, getPartAssignments, getPieceNotes, getRehearsalPlan, getScanTasks } from '#lib/server/repertoire.ts';
import { isGap, priorityRank } from '#lib/repertoire/missing-parts.ts';
import { scanners } from '#lib/server/scan-tasks.ts';
import { assignmentEditor, comingConcerts } from '#lib/server/part-assignments.ts';
import { choicesAt } from '#lib/music/part-assignments.ts';
import { daysUntilDue, loanState, loansOf } from '#lib/loans/loans.ts';
import { formatDay } from '#lib/events/format.ts';
import { missingVoices, readInstrumentation } from '#lib/music/instrumentation.ts';
import { partBoard } from '#lib/music/part-board.ts';
import { folderUrl, partUrl } from '#lib/server/catalog.ts';
import { folderTools } from '#lib/server/piece-folder.ts';
import { listsOverlap } from '#lib/repertoire/lists.ts';
import { parseContents } from '#lib/repertoire/contents.ts';
import { parseFacts } from '#lib/repertoire/facts.ts';
import { workKey } from '#lib/music/piece-name.ts';
import { formatDuration } from '#lib/repertoire/duration.ts';
import { concertSummary, getLibrary, namedItem, type Library, type LibraryPiece } from '#lib/server/library.ts';
import { recordingsOfPiece } from '#lib/server/album.ts';
import { audioParts, audioUrl } from '#lib/music/listen.ts';
import * as t from '#lib/i18n/texts.ts';
import { bannerOf } from './banner.ts';
import { notesFor } from './notes.ts';

/** Everything the piece's page shows, for the one looking at it. */
export async function pieceView(locals: App.Locals, id: string, url: URL) {
	const on = features();
	const [library, feedback, plan, loans, pieceNotes, access, music, assignments] = await Promise.all([
		getLibrary(),
		getFeedback(),
		getRehearsalPlan(),
		on.loans ? getLoans() : null,
		getPieceNotes(),
		locals.access.user ? getAccessList() : null,
		getMusicConfig(),
		getPartAssignments()
	]);
	const piece = library.piecesById.get(id);
	if (!piece) {
		if (!library.catalog.ok) error(503, t.messages.archiveUnavailable);
		error(404, t.messages.noPiece);
	}

	const { detail, sheet } = piece;
	// The Besetzung (#249), and what of it has no part to play from.
	const scored = readInstrumentation(sheet?.instrumentation, music);
	const unscored = detail?.parts.length ? missingVoices(scored, playedParts(detail), music) : [];
	const byComposer = piece.composer
		? library.pieces.filter((other) => other.id !== piece.id && sameComposer(other.composer, piece.composer))
		: [];
	const work = workKey(piece.title);
	const canClose = locals.access.rights.has('stuecke.bearbeiten');
	// "Wieder spielen": the +1s on the piece's open or planned wish.
	const user = feedbackUser(locals);
	const againWish = (feedback?.wishes ?? []).find((wish) => wish.pieceId === piece.id && (wish.status === 'open' || wish.status === 'planned'));
	// The member's own parts (#216), matched like "Meine Noten": from their instruments in "Mitglieder".
	const member = locals.access.user ? access?.membersByEmail.get(normalizeEmail(locals.access.user.email)) : undefined;
	// What they play here: their own instruments, or the part assigned to them (#262) for this piece and its coming concerts.
	const choices = member
		? choicesAt(
				{ email: member.email, choices: parseInstruments(member.instrument ?? '', config) },
				assignments.assignments,
				{ piece: sheet?.title ?? piece.title, concerts: comingConcerts(library, piece) },
				config
			)
		: [];
	const played = detail && choices.length ? playedParts(detail) : [];
	// "Zu scannen": the piece's gaps with their planned scans, for whoever plans them.
	const gaps = canClose ? (detail?.parts ?? []).filter(isGap) : [];
	const [tasks, people] = gaps.length ? await Promise.all([getScanTasks(), scanners().catch(() => [])]) : [new Map(), []];
	const me = normalizeEmail(locals.access.user?.email ?? '');
	const viewer = locals.auth === 'on' && !!member;
	const mine = choices.flatMap((choice) => {
		const { own, shared } = matchParts(played, choice, music);
		return [...own.map((part) => ({ part, shared: false })), ...shared.map((part) => ({ part, shared: true }))];
	});
	const [recordings, banner, folder] = await Promise.all([recordingsOfPiece(locals, piece.id), bannerOf(piece), folderTools(locals, piece)]);
	return {
		// Our own recordings of it from concerts (#408), for members, starting where it starts.
		recordings,
		banner,
		canEdit: locals.access.rights.has('stuecke.bearbeiten') && !!sheet,
		scans:
			gaps.length && people.length
				? {
						scanners: people,
						gaps: gaps
							.map((part) => {
								const task = tasks.get(part.id);
								return {
									id: part.id,
									label: part.label,
									status: part.status,
									priority: task?.priority,
									assignee: task?.assignee,
									assigneeName: task?.assignee ? people.find((person) => person.email === task.assignee)?.name || task.assignee : undefined,
									mine: !!me && task?.assignee === me,
									done: !!task?.done
								};
							})
							.sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority))
					}
				: null,
		// The Stimmensatz of this piece alone (#251), once there are parts to print.
		canPrintSet: locals.access.rights.has('stuecke.bearbeiten') && !!piece.detail?.parts.length,
		saved: url.searchParams.has('gespeichert'),
		// How many programmes followed a rename.
		renamedIn: Number(url.searchParams.get('gespeichert')) || 0,
		// Reports still looked after (new, or with the scanning team), shown quietly on the parts so
		// nobody reports the same thing twice. Who reported is for admins only.
		reports: {
			open: (feedback?.reports ?? [])
				.filter((report) => report.pieceId === piece.id && isActiveReport(report))
				.map(({ id, part, fileId, kind, comment, status, reportedAt, reportedBy }) => ({
					id,
					part,
					fileId,
					kind,
					comment,
					status: status as 'open' | 'scan',
					reportedAt,
					reportedBy: canClose ? reportedBy : undefined
				})),
			// Without parts, only the Hörbeispiel of a piece in the sheet can be reported.
			state: !detail && !sheet
				? ('no-parts' as const)
				: !feedbackUser(locals)
					? ('sign-in' as const)
					: feedback?.tables.reports
						? ('ready' as const)
						: ('not-set-up' as const),
			canClose,
			kinds: detail ? REPORT_KINDS : (['recording'] as ReportKind[]),
			// What "Hörbeispiel falsch" is about: the link, or "keins".
			recording: sheet?.recording ?? (sheet?.noRecording ? t.sheetValues.noRecording : undefined),
			instruments: playableInstruments(config),
			common: commonInstruments(config),
			present: [...new Set((detail?.parts ?? []).filter((part) => part.status !== 'missing').flatMap((part) => part.instruments))]
		},
		// Own parts first, then the shared ones they may play from; PDFs open in the practice viewer, as in "Meine Noten".
		mine: mine
			.filter(({ part }, i) => mine.findIndex((other) => other.part.id === part.id) === i)
			.sort((a, b) => Number(a.shared) - Number(b.shared))
			.map(({ part, shared }) => ({
				id: part.id,
				label: part.label,
				shared,
				status: part.status,
				url: viewer && part.mimeType === 'application/pdf' ? `/ueben/${encodeURIComponent(part.id)}` : partUrl(part.id, part.mimeType, locals.access.viaLink)
			})),
		piece: {
			id: piece.id,
			title: piece.title,
			composer: piece.composer,
			catalogue: piece.catalogue,
			// A medley's songs with their composers, from "Inhalt".
			contents: parseContents(sheet?.contents),
			// Background for the Moderation and the Programmheft (#411).
			facts: parseFacts(sheet?.facts),
			category: piece.category,
			programs: piece.programs,
			partCount: piece.partCount,
			status: piece.status,
			folderUrl: detail ? folderUrl(detail.id) : undefined,
			// Every Hörbeispiel from the sheet: a movement, section or version each.
			recordings: sheet?.recordings ?? [],
			// Audio files in its folder: a Hörbeispiel played in the app, for members.
			audio: viewer ? audioParts(detail?.parts ?? []).map((part) => ({ id: part.id, label: part.label, src: audioUrl(part.id), type: part.mimeType })) : [],
			// Every PDF opens in the app's viewer for members; Drive only for other files and with sign-in off.
			parts: (detail?.parts ?? []).map((part) => ({
				...part,
				url: !viewer
					? partUrl(part.id, part.mimeType, locals.access.viaLink)
					: part.mimeType === 'application/pdf'
						? `/ueben/${encodeURIComponent(part.id)}`
						: part.kind === 'audio'
							? audioUrl(part.id)
							: partUrl(part.id, part.mimeType, locals.access.viaLink)
			})),
			sections: (detail?.sections ?? []).map((section) => ({ ...section, folderUrl: folderUrl(section.folderId) })),
			// The Besetzung as a seating plan, and what of it has no part (#249).
			// The conductor's score is always needed: present unless no file is there (#249).
			besetzung: {
				voices: scored,
				missing: unscored,
				score: !!detail?.parts.some((part) => part.kind === 'partitur' && part.status !== 'missing'),
				// Solo parts ("@Geige", "Solo"): beside the conductor on the plan.
				soloists: [...new Set((detail?.parts ?? []).filter((part) => part.kind === 'solo').flatMap((part) => part.instruments))]
			},
			info: {
				duration: sheet?.duration ? formatDuration(sheet.duration) : undefined,
				publisher: sheet?.publisher,
				arranger: sheet?.arranger,
				genre: sheet?.genre,
				difficulty: sheet?.difficulty,
				// "2026-10-22" reads "22. Oktober 2026"; anything else as entered.
				reviewedAt: sheet?.reviewedAt && /^\d{4}-\d{2}-\d{2}$/.test(sheet.reviewedAt) ? formatDay(sheet.reviewedAt, config.locale) : sheet?.reviewedAt,
				notes: sheet?.notes
			}
		},
		again: user && on.wishes && feedback?.tables.wishes
			? {
					votes: againWish?.votes.length ?? 0,
					mine: !!againWish?.votes.includes(user.email.toLowerCase()),
					planned: againWish?.status === 'planned'
				}
			: null,
		// Rented or borrowed (#119): from whom and until when, so it goes back in time.
		loans: loansOf(loans?.loans ?? [], sheet?.title ?? piece.title).map((loan) => ({
			from: loan.from,
			dueAt: loan.dueAt ? formatDay(loan.dueAt, config.locale) : loan.dueText || undefined,
			state: loanState(loan, library.today),
			days: daysUntilDue(loan, library.today)
		})),
		canManageLoans: canClose && !!loans,
		// Coming up: concerts with this piece on the programme and rehearsals that plan it.
		upcoming: upcoming(library, piece, plan?.byEvent),
		playedAt: piece.playedAt
			.map((id) => library.concertsById.get(id))
			.filter((concert) => concert !== undefined)
			.filter((concert) => !concert.event || concert.event.past)
			.map(concertSummary),
		// Other folders of the same work ("Sinfonie Nr4 Satz 2 - Streicherbesetzung"), then
		// "Weitere Werke von Bach": the same composer, as read from the folder or corrected in the sheet.
		otherVersions: byComposer.filter((other) => work && workKey(other.title) === work).map(summary),
		moreByComposer: byComposer.filter((other) => !work || workKey(other.title) !== work).map(summary),
		sheet: library.sheet,
		// New sheet music from the app (#193): the folder to create, or uploads into it.
		folder,
		// The Stimmen board: the Besetzung row by row with the files that fill it.
		board: detail && locals.access.rights.has('archiv.bearbeiten') ? partBoard(detail.parts, sheet?.instrumentation, music) : null,
		canEditBesetzung: canClose,
		folderCreated: url.searchParams.has('ordner'),
		notes: notesFor(library, piece, pieceNotes.notes, locals),
		assignments: assignmentEditor(library, piece, assignments.assignments, access, locals)
	};
}

/** Upcoming calendar events this piece is part of, soonest first. */
function upcoming(library: Library, piece: LibraryPiece, planned: Map<string, { pieceName: string }[]> | undefined) {
	if (!library.schedule.ok) return [];
	const concerts = new Set(piece.playedAt);
	return library.schedule.events.filter(
		(event) =>
			!event.past &&
			(event.type === 'konzert'
				? concerts.has(event.id)
				: (planned?.get(event.id) ?? []).some((entry) => namedItem(library, entry.pieceName).pieceId === piece.id))
	);
}

/** Shares a composer: "Mozart, Haydn" and "Haydn" do. */
const sameComposer = listsOverlap;

const summary = ({ id, title, catalogue, status, programs }: LibraryPiece) => ({ id, title, catalogue, status, programs });
