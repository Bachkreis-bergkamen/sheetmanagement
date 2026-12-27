import { normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { forScanning, scanQueue, SUGGESTED_STATUS, type Report } from '#lib/feedback/feedback.ts';
import * as t from '#lib/i18n/texts.ts';
import type { MarkableStatus } from '#lib/music/status-word.ts';
import { PRIORITIES } from '#lib/repertoire/priority.ts';
import { fileUrl } from '#lib/server/catalog.ts';
import { getLibrary } from '#lib/server/library.ts';
import { offersToReview } from '#lib/server/offers.ts';
import { getFeedback } from '#lib/server/repertoire.ts';
import { scanners } from '#lib/server/scan-tasks.ts';
import { driveWriteEnabled } from '#lib/server/services.ts';
import type { Library } from '#lib/server/library.ts';
import { foundByCheck, placeholderFor } from './findings.ts';

/**
 * Meldungen: what members report and what the page check finds, in one inbox. An organiser has
 * a quick look and hands it to the scanning team with a priority, or dismisses it; the team
 * works through "Zum Scannen", piece by piece, and ticks off what's rescanned.
 */

export const STATUS_WORDS = Object.keys(config.naming.status) as MarkableStatus[];
const VIEWS = { neu: 'inbox', scannen: 'scan', erledigt: 'done' } as const;

export async function reportsView(locals: App.Locals, url: URL) {
	const view = VIEWS[url.searchParams.get('ansicht') as keyof typeof VIEWS] ?? 'inbox';
	const mineOnly = url.searchParams.has('meine');
	const [feedback, library, people, offers] = await Promise.all([getFeedback(), getLibrary(), scanners().catch(() => []), offersToReview()]);
	const driveWrite = driveWriteEnabled();
	const base = { view, mineOnly, driveWrite, offers, scanners: people, priorities: PRIORITIES };
	if (!feedback?.tables.reports) return { ...base, state: 'not-set-up' as const, inbox: [], found: [], scan: [], done: [], statusWords: [] };

	const me = normalizeEmail(locals.access.user?.email ?? '');
	const nameOf = new Map(people.map((person) => [person.email, person.name]));
	const file = fileOf(library);
	const shown = feedback.reports.map(({ driveComment, ...report }) => ({
		...report,
		inDrive: !!driveComment,
		url: file(report.pieceId, report.fileId)?.url,
		suggested: SUGGESTED_STATUS[report.kind],
		task: report.task || t.reports.taskFor[report.kind] || '',
		scannable: forScanning(report.kind),
		assigneeName: report.assignee ? nameOf.get(report.assignee) || report.assignee : undefined,
		mine: !!me && report.assignee === me,
		// A part reported as missing, not yet in Drive: the placeholder it would get.
		placeholder: report.kind === 'missing' && report.part && !report.fileId ? placeholderFor(library, report.pieceId, report.part) : undefined,
		// "Hörbeispiel falsch": the one there now, next to the suggestion.
		recording: report.kind === 'recording' ? recordingOf(library, report.pieceId) : undefined
	}));
	const newest = (a: Pick<Report, 'reportedAt' | 'row'>, b: Pick<Report, 'reportedAt' | 'row'>) => b.reportedAt.localeCompare(a.reportedAt) || b.row - a.row;
	const reported = new Set(shown.filter((report) => report.status === 'open' || report.status === 'scan').map((report) => report.fileId));

	return {
		...base,
		state: 'ready' as const,
		statusWords: STATUS_WORDS.map((status) => ({ status, word: config.naming.status[status] })),
		inbox: shown.filter((report) => report.status === 'open').sort(newest),
		// What the page check found that nobody reported yet.
		found: (await foundByCheck(library)).filter((hint) => !reported.has(hint.fileId)),
		scan: scanQueue(shown.filter((report) => report.status === 'scan')),
		done: shown
			.filter((report) => report.status === 'done' || report.status === 'dismissed')
			.sort(newest)
			.slice(0, 100)
	};
}

/** A reported file's link, from the archive; undefined when it isn't there (any more). */
function fileOf(library: Library) {
	return (pieceId: string, fileId: string) => {
		const part = fileId ? library.piecesById.get(pieceId)?.detail?.parts.find((p) => p.id === fileId) : undefined;
		return part && { url: fileUrl(part.id, part.mimeType), label: part.label };
	};
}

/** A piece's Hörbeispiel as the sheet has it: the link, "keins", or empty; null without a row. */
function recordingOf(library: Library, pieceId: string): string | null {
	const sheet = library.piecesById.get(pieceId)?.sheet;
	if (!sheet) return null;
	return sheet.recording ?? (sheet.noRecording ? t.sheetValues.noRecording : '');
}
