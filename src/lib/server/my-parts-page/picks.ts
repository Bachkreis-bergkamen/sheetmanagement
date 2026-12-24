import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { formatInstruments, parseInstruments, sectionsOf } from '#lib/music/my-parts.ts';
import { getLibrary, isPastConcert } from '#lib/server/library.ts';
import { programFor } from '#lib/server/my-concerts.ts';
import { getAccessList } from '#lib/server/repertoire.ts';
import { saveOwnPick } from '#lib/server/part-assignments.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { SheetLayoutError } from '#lib/server/sheet-writes.ts';
import { saveSignup, signupsIfOn } from '#lib/server/signups.ts';
import { feedbackUser } from '#lib/server/feedback.ts';
import * as t from '#lib/i18n/texts.ts';

/**
 * The part played at one concert, of the member's own ("Geige II"), or all of them again:
 * saved with their answer to it. Picking one without an answer yet is a Zusage.
 */
export async function pickConcertPart(locals: App.Locals, request: Request) {
	const data = await request.formData();
	const id = String(data.get('konzert') ?? '');
	const instrument = String(data.get('instrument') ?? '').trim();
	const user = feedbackUser(locals);
	if (!user) return fail(403, { partError: t.signups.signInNeeded, partConcert: id });
	const [library, access, signups] = await Promise.all([getLibrary(), getAccessList(), signupsIfOn()]);
	const event = library.schedule.ok ? library.schedule.byId.get(id) : undefined;
	if (!signups || !event || event.past || event.type !== 'konzert') return fail(404, { partError: t.signups.gone, partConcert: id });
	const member = access?.membersByEmail.get(normalizeEmail(user.email));
	const own = sectionsOf(parseInstruments(member?.instrument ?? '', config));
	if (instrument && !own.includes(instrument)) return fail(400, { partError: t.myParts.playing.failed, partConcert: id });
	const answer = signups.byEvent.get(id)?.find((signup) => signup.email === normalizeEmail(user.email));
	const concert = library.concertsById.get(id);
	try {
		// With an answer the part goes with it, as on the concert's page. Without one it's only
		// their own pick (#505): choosing a part never says they're coming.
		if (answer) await saveSignup({ id: event.id, label: `${event.displayTitle} · ${event.date.long}` }, user, { answer: answer.answer, instrument });
		else if (concert?.sheet) await saveOwnPick(user.email, concert.sheet, undefined, instrument);
		else return fail(409, { partError: t.myParts.playing.answerFirst, partConcert: id });
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { partError: t.signups.notSetUp, partConcert: id });
		const { status, message } = notSaved('Saving the part for a concert', cause, t.signups.failed);
		return fail(status, { partError: message, partConcert: id });
	}
	// For every piece now: the picks piece by piece there go.
	if (answer && concert?.sheet) await saveOwnPick(user.email, concert.sheet, undefined, '').catch((cause) => console.error('Clearing the part picks failed:', cause));
	return { partSaved: id, partAnswered: !!answer };
}

/** The part played in one piece at a concert, of the member's own ("Geige I" here, "Geige II" there), or all of them. */
export async function pickPiecePart(locals: App.Locals, request: Request) {
	const data = await request.formData();
	const id = String(data.get('konzert') ?? '');
	const pieceId = String(data.get('stueck') ?? '');
	const instrument = String(data.get('instrument') ?? '').trim();
	const user = feedbackUser(locals);
	if (!user) return fail(403, { partError: t.signups.signInNeeded, partConcert: id });
	const [library, access] = await Promise.all([getLibrary(), getAccessList()]);
	const concert = library.concertsById.get(id);
	const piece = library.piecesById.get(pieceId);
	const member = access?.membersByEmail.get(normalizeEmail(user.email));
	if (!concert?.sheet || isPastConcert(concert, library.today) || !piece?.sheet || !programFor(concert, member).some((item) => item.pieceId === pieceId)) {
		return fail(404, { partError: t.messages.noPiece, partConcert: id });
	}
	const own = parseInstruments(member?.instrument ?? '', config);
	if (instrument && !sectionsOf(own).includes(instrument)) return fail(400, { partError: t.myParts.playing.failed, partConcert: id });
	try {
		// "Alle": every part of theirs, written out, so it holds over the concert's part.
		await saveOwnPick(user.email, concert.sheet, piece.sheet.title, instrument || formatInstruments(own));
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { partError: t.partAssignments.notSetUp, partConcert: id });
		const { status, message } = notSaved('Saving the part for a piece', cause, t.partAssignments.failed);
		return fail(status, { partError: message, partConcert: id });
	}
	return { piecePartSaved: pieceId };
}
