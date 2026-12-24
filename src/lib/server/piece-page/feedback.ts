import { error, fail } from '@sveltejs/kit';
import { feedbackUser, playAgain } from '#lib/server/feedback.ts';
import { reportFromForm } from '#lib/server/report-form.ts';
import { isOn } from '#lib/server/env.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { SheetLayoutError } from '#lib/server/sheet-writes.ts';
import { getLibrary } from '#lib/server/library.ts';
import * as t from '#lib/i18n/texts.ts';

/** "Wieder spielen": a +1 on the piece's wish. */
export async function wishAgain(locals: App.Locals, id: string) {
	const user = feedbackUser(locals);
	if (!isOn('wishes')) return fail(404, { againError: t.wishes.failed });
	if (!user) return fail(403, { againError: t.wishes.signInNeeded });
	const piece = (await getLibrary()).piecesById.get(id);
	if (!piece) error(404, t.messages.noPiece);
	try {
		return { againSaved: await playAgain(piece, user) };
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { againError: t.wishes.notSetUp });
		const { status, message } = notSaved('Saving "Wieder spielen"', cause, t.wishes.failed);
		return fail(status, { againError: message });
	}
}

/** A problem with one of its parts. */
export async function reportPart(locals: App.Locals, id: string, request: Request) {
	const user = feedbackUser(locals);
	if (!user) return fail(403, { reportError: t.reports.signInNeeded });
	// The same as from the practice viewer and "Meine Noten" (#306).
	const result = await reportFromForm(user, id, await request.formData());
	return 'reportError' in result ? fail(result.status, { reportError: result.reportError }) : result;
}
