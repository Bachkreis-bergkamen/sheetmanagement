import { fail } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { answerPhotos } from '#lib/server/photos.ts';
import { getStore } from '#lib/server/db/index.ts';
import { signedInEmail } from './signed-in.ts';

/** What a member decides for themselves: reminders by email, photos, practice time and notes in the parts. */

/** Turns reminders by email off or on again; kept in the store, not the sheet. */
export async function saveMail(locals: App.Locals, request: Request) {
	const email = signedInEmail(locals);
	const off = (await request.formData()).get('off') === 'true';
	try {
		await getStore().setMailOptOut(email, off);
		return { mailSaved: true };
	} catch (error) {
		console.error('Changing email reminders failed:', error);
		return fail(503, { mailMessage: t.email.profileFailed });
	}
}

/** Whether the member may appear in the orchestra's photos and videos (#299); not for a young player with parents. */
export async function savePhotoConsent(locals: App.Locals, request: Request) {
	const email = signedInEmail(locals);
	const allowed = (await request.formData()).get('allowed');
	if (allowed !== 'yes' && allowed !== 'no') return fail(400, { photoMessage: t.photos.failed });
	try {
		if (!(await answerPhotos(email, email, allowed === 'yes'))) return fail(403, { photoMessage: t.photos.byParents });
		return { photoSaved: true };
	} catch (error) {
		console.error('Saving a photo consent failed:', error);
		return fail(503, { photoMessage: t.photos.failed });
	}
}

/** Practice time on or off; turning it off keeps what was recorded until it's deleted. */
export async function savePractice(locals: App.Locals, request: Request) {
	const email = signedInEmail(locals);
	const on = (await request.formData()).get('on') === 'true';
	try {
		await getStore().setPracticeOn(email, on);
		return { practiceSaved: true };
	} catch (error) {
		console.error('Changing practice time failed:', error);
		return fail(503, { practiceMessage: t.practice.failed });
	}
}

/** Forgets all of the member's own practice time. */
export async function deletePracticeTime(locals: App.Locals) {
	const email = signedInEmail(locals);
	try {
		await getStore().deletePractice(email);
		return { practiceDeleted: true };
	} catch (error) {
		console.error('Deleting practice time failed:', error);
		return fail(503, { practiceMessage: t.practice.failed });
	}
}

/** Forgets all of the member's own notes in the parts. */
export async function deletePartNotes(locals: App.Locals) {
	const email = signedInEmail(locals);
	try {
		await getStore().deleteMarks(email);
		return { marksDeleted: true };
	} catch (error) {
		console.error('Deleting notes failed:', error);
		return fail(503, { practiceMessage: t.practice.failed });
	}
}
