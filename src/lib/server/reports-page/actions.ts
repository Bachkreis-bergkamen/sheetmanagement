import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import type { MarkableStatus } from '#lib/music/status-word.ts';
import { PRIORITIES } from '#lib/repertoire/priority.ts';
import { confirmMissingPart, formText, markReportedFile, sendFoundToScan, sendToScan, setReportStatus, useSuggestedRecording, type ScanJob } from '#lib/server/feedback.ts';
import { getLibrary } from '#lib/server/library.ts';
import { dismissPartHint } from '#lib/server/part-checks.ts';
import { getFeedback } from '#lib/server/repertoire.ts';
import { scanners } from '#lib/server/scan-tasks.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { SheetLayoutError } from '#lib/server/sheet-writes.ts';
import { foundByCheck, placeholderFor } from './findings.ts';
import { STATUS_WORDS } from './view.ts';

/** What an organiser or the scanning team does with a report. Only with "stuecke.bearbeiten" (pages.ts). */

async function run(work: () => Promise<boolean | null | undefined>, done: Record<string, unknown> = {}) {
	try {
		const result = await work();
		if (result === undefined) return fail(404, { message: t.reports.gone });
		// Saved in the sheet; Drive refused (no editor access?) and the log has the details.
		return result === false ? { saved: true, warning: t.reports.driveFailed, ...done } : { saved: true, ...done };
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { message: cause.message });
		const { status, message } = notSaved('Changing a problem report', cause, t.reports.failed);
		return fail(status, { message });
	}
}

/** The triage form: priority, who scans (only someone who may), what to do. */
async function readJob(data: FormData): Promise<ScanJob | string> {
	const priority = PRIORITIES.find((p) => p === data.get('priority'));
	const assignee = normalizeEmail(formText(data, 'assignee'));
	if (assignee && !(await scanners()).some((person) => person.email === assignee)) return t.gaps.notScanner;
	return { priority, assignee, task: formText(data, 'task', 300) };
}

export async function changeStatus(locals: App.Locals, request: Request, status: 'open' | 'done' | 'dismissed') {
	const by = locals.access.user ?? undefined;
	const data = await request.formData();
	return run(() => setReportStatus(formText(data, 'id', 40), status, formText(data, 'note', 500), by));
}


/** Hands a report to the scanning team, or changes its job. */
export async function sendReportToScan(locals: App.Locals, request: Request) {
	const by = locals.access.user ?? undefined;
	const data = await request.formData();
	const job = await readJob(data);
	if (typeof job === 'string') return fail(400, { message: job });
	if (!by) return fail(403, { message: t.reports.failed });
	return run(() => sendToScan(formText(data, 'id', 40), job, by), { sent: true });
}

/** A finding of the page check, agreed with: a report by the app, straight to the scanning team. */
export async function sendFindingToScan(locals: App.Locals, request: Request) {
	const by = locals.access.user ?? undefined;
	const data = await request.formData();
	const job = await readJob(data);
	if (typeof job === 'string') return fail(400, { message: job });
	if (!by) return fail(403, { message: t.reports.failed });
	// The hint as it stands now, not as the form says, so only real findings become reports.
	const fileId = formText(data, 'fileId', 100);
	const found = (await foundByCheck(await getLibrary())).find((hint) => hint.fileId === fileId);
	if (!found) return fail(404, { message: t.gaps.hintGone });
	const { pieceId, pieceName, part, kind, comment } = found;
	return run(() => sendFoundToScan({ pieceId, pieceName, part, fileId, kind, comment }, job, by).then((drive) => drive ?? true), { sent: true });
}

/** The finding is wrong (a short part can be right): not shown again for this version of the file. */
export async function dismissFinding(request: Request) {
	await dismissPartHint(formText(await request.formData(), 'fileId', 100));
	return { saved: true };
}

/** A missing part is really missing: Drive gets its placeholder, or the page says what to make by hand. */
export async function confirmMissing(request: Request) {
	const data = await request.formData();
	const id = formText(data, 'id', 40);
	const report = (await getFeedback())?.reports.find((r) => r.id === id);
	if (!report || report.kind !== 'missing' || !report.part || report.fileId) return fail(404, { message: t.reports.gone });
	// Worked out here, not taken from the form, so only the convention's name is ever created.
	const placeholder = placeholderFor(await getLibrary(), report.pieceId, report.part);
	if (!placeholder) return fail(404, { message: t.reports.gone });
	try {
		const created = await confirmMissingPart(id, placeholder);
		if (created === undefined) return fail(404, { message: t.reports.gone });
		if (!created) return { saved: false, manual: { id, name: placeholder.name, folderUrl: placeholder.folderUrl } };
		return { saved: true };
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { message: cause.message });
		const { status, message } = notSaved('Confirming a missing part', cause, t.reports.failed);
		return fail(status, { message });
	}
}

/** The suggested Hörbeispiel becomes the piece's, and the report is done. */
export async function useSuggestion(request: Request) {
	const data = await request.formData();
	const id = formText(data, 'id', 40);
	const report = (await getFeedback())?.reports.find((r) => r.id === id);
	const sheet = report && (await getLibrary()).piecesById.get(report.pieceId)?.sheet;
	if (!report || report.kind !== 'recording' || !report.link || !sheet) return fail(404, { message: t.reports.gone });
	return run(() => useSuggestedRecording(id, sheet));
}

/** Puts what is wrong into the reported file's name (UNVOLLSTÄNDIG …). */
export async function markFile(request: Request) {
	const data = await request.formData();
	const status = formText(data, 'status') as MarkableStatus;
	if (!STATUS_WORDS.includes(status)) return fail(400, { message: t.reports.failed });
	return run(() => markReportedFile(formText(data, 'id', 40), status));
}
