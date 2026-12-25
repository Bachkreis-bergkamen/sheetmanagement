import { fail, redirect, type Action } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { getStore } from '#lib/server/db/index.ts';
import { askLonger, confirmReceipt } from '#lib/server/lending-wishes.ts';
import { readOutcome } from '#lib/tour/tour.ts';
import { deletePartNotes, deletePracticeTime, saveMail, savePhotoConsent, savePractice } from './choices.ts';
import { saveMember } from './member.ts';
import { changeAccessLink, changePassword, disconnectApp, endOtherSessions, renewFeed, revokeFeed } from './sign-in.ts';
import { signedIn } from './signed-in.ts';

/**
 * The profile's forms, for /profil and the pages of its areas alike: each area posts to itself,
 * so its messages show there, and forms sent to /profil from elsewhere keep working. Each
 * function only ever touches the signed-in member's data.
 */
export const profileActions = {
	save: ({ locals, request }) => saveMember(locals, request),
	password: ({ locals, request, cookies, getClientAddress }) => changePassword(locals, request, cookies, getClientAddress()),
	link: ({ locals, request, cookies, url }) => changeAccessLink(locals, request, cookies, url.origin),
	feed: ({ locals }) => renewFeed(locals),
	feedRevoke: ({ locals }) => revokeFeed(locals),
	appRevoke: ({ locals, request }) => disconnectApp(locals, request),
	everywhere: ({ locals, request, cookies }) => endOtherSessions(locals, request, cookies),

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
} satisfies Record<string, Action>;
