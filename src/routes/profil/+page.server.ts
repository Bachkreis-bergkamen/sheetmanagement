import { fail, redirect } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { getStore } from '#lib/server/db/index.ts';
import { askLonger, confirmReceipt } from '#lib/server/lending-wishes.ts';
import { deletePartNotes, deletePracticeTime, saveMail, savePhotoConsent, savePractice } from '#lib/server/profile-page/choices.ts';
import { saveMember } from '#lib/server/profile-page/member.ts';
import { changeAccessLink, changePassword, disconnectApp, renewFeed, revokeFeed } from '#lib/server/profile-page/sign-in.ts';
import { signedIn } from '#lib/server/profile-page/signed-in.ts';
import { profileView } from '#lib/server/profile-page/view.ts';
import { readOutcome } from '#lib/tour/tour.ts';
import type { Actions, PageServerLoad } from './$types';

/** The member's own profile; each function in #lib/server/profile-page only ever touches the signed-in member's data. */
export const load: PageServerLoad = ({ locals, url, cookies }) => profileView(locals, url, cookies);

export const actions: Actions = {
	save: ({ locals, request }) => saveMember(locals, request),
	password: ({ locals, request, cookies, getClientAddress }) => changePassword(locals, request, cookies, getClientAddress()),
	link: ({ locals, request, cookies, url }) => changeAccessLink(locals, request, cookies, url.origin),
	feed: ({ locals }) => renewFeed(locals),
	feedRevoke: ({ locals }) => revokeFeed(locals),
	appRevoke: ({ locals, request }) => disconnectApp(locals, request),

	/** The borrower has the instrument, in the state noted (#296). */
	confirmLoan: ({ locals, request }) => {
		signedIn(locals);
		return confirmReceipt(locals, request);
	},
	/** Asks to keep a lent instrument longer (#549). */
	keepLonger: ({ locals, request }) => {
		signedIn(locals);
		return askLonger(locals, request);
	},

	mail: ({ locals, request }) => saveMail(locals, request),
	photos: ({ locals, request }) => savePhotoConsent(locals, request),
	practice: ({ locals, request }) => savePractice(locals, request),
	practiceDelete: ({ locals }) => deletePracticeTime(locals),
	marksDelete: ({ locals }) => deletePartNotes(locals),

	/** How the tour ended (finished or skipped), so it isn't offered again; kept in the store, like the opt-out. */
	tour: async ({ locals, request }) => {
		const user = locals.access.user;
		if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
		const outcome = readOutcome((await request.formData()).get('outcome'));
		if (!outcome) return fail(400, { tourSaved: false });
		try {
			await getStore().setTour(normalizeEmail(user.email), outcome);
			return { tourSaved: true };
		} catch (error) {
			console.error('Saving the tour state failed:', error);
			return fail(503, { tourSaved: false });
		}
	}
};
