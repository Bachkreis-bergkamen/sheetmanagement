import { fail } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { saveInstruments } from '#lib/server/my-parts-page/instruments.ts';
import { pickConcertPart, pickPiecePart } from '#lib/server/my-parts-page/picks.ts';
import { myPartsView } from '#lib/server/my-parts-page/view.ts';
import { savePracticeList } from '#lib/server/practice-list.ts';
import { saveRehearsalAsk } from '#lib/server/rehearsal-asks.ts';
import type { Actions, PageServerLoad } from './$types';

/** Remembers the instrument in the browser too: for people not in "Mitglieder" and while sign-in is off. */
const COOKIE = 'instrument';
const YEAR = 365 * 24 * 60 * 60;

export const load: PageServerLoad = ({ url, cookies, locals }) => myPartsView(locals, url, cookies.get(COOKIE));

export const actions: Actions = {
	part: ({ request, locals }) => pickConcertPart(locals, request),
	piecePart: ({ request, locals }) => pickPiecePart(locals, request),
	practiceList: ({ request, locals }) => savePracticeList(locals, request),
	ask: ({ request, locals }) => saveRehearsalAsk(locals, request),
	save: async ({ request, cookies, locals, url }) => {
		const text = await saveInstruments(locals, await request.formData());
		if (!text) return fail(400, { message: t.myParts.pickInstrument });
		cookies.set(COOKIE, text, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: YEAR, secure: url.protocol === 'https:' });
		return { saved: true };
	}
};
