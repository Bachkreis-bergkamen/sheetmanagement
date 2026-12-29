import { error } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { commonInstruments, playableInstruments } from '#lib/music/my-parts.ts';
import { partBoard } from '#lib/music/part-board.ts';
import { isGap, priorityRank } from '#lib/repertoire/missing-parts.ts';
import { folderUrl } from '#lib/server/catalog.ts';
import { scoresOf } from '#lib/server/from-score.ts';
import { getLibrary, type LibraryPiece } from '#lib/server/library.ts';
import { assignmentEditor } from '#lib/server/part-assignments.ts';
import { folderTools } from '#lib/server/piece-folder.ts';
import { getAccessList, getMusicConfig, getPartAssignments, getScanTasks } from '#lib/server/repertoire.ts';
import { SCAN_RIGHT, scanners } from '#lib/server/scan-tasks.ts';

/**
 * The organisers' work on a piece's sheet music (/stuecke/[id]/noten): its files in Drive, what
 * is still to scan, and who plays which part. Each only for those whose rights cover it.
 */
export async function manageView(locals: App.Locals, id: string, url: URL) {
	const [library, access, music, assignments] = await Promise.all([getLibrary(), getAccessList(), getMusicConfig(), getPartAssignments()]);
	const piece = library.piecesById.get(id);
	if (!piece) {
		if (!library.catalog.ok) error(503, t.messages.archiveUnavailable);
		error(404, t.messages.noPiece);
	}
	const { detail, sheet } = piece;
	const { rights } = locals.access;
	const [folder, scans] = await Promise.all([folderTools(locals, piece), scansOf(locals, piece)]);
	return {
		piece: { id: piece.id, title: piece.title, folderUrl: detail ? folderUrl(detail.id) : undefined },
		// New sheet music from the app (#193): the folder to create, or uploads into it.
		folder,
		folderCreated: url.searchParams.has('ordner'),
		/** File names already in the folder, to say which upload replaces one. */
		existing: (detail?.parts ?? []).filter((part) => !part.subfolder).map((part) => part.fileName),
		// The Stimmen board: the Besetzung row by row with the files that fill it.
		board: detail && rights.has('archiv.bearbeiten') ? partBoard(detail.parts, sheet?.instrumentation, music) : null,
		canEditBesetzung: rights.has('stuecke.bearbeiten'),
		/** A missing part can be cut out of the score. */
		cutsParts: rights.has('stuecke.bearbeiten') && scoresOf(detail?.parts ?? []).length > 0,
		instruments: playableInstruments(config),
		common: commonInstruments(config),
		scans,
		assignments: assignmentEditor(library, piece, assignments.assignments, access, locals)
	};
}

/** "Zu scannen": the piece's gaps with their planned scans, for whoever plans them. */
async function scansOf(locals: App.Locals, piece: LibraryPiece) {
	const gaps = locals.access.rights.has(SCAN_RIGHT) ? (piece.detail?.parts ?? []).filter(isGap) : [];
	if (!gaps.length) return null;
	const [tasks, people] = await Promise.all([getScanTasks(), scanners().catch(() => [])]);
	if (!people.length) return null;
	const me = normalizeEmail(locals.access.user?.email ?? '');
	return {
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
	};
}
