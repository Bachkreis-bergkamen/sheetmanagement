import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { EraseAddressError, eraseMember, previewErase } from '#lib/server/erase.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { refreshAfterWrite } from '#lib/server/sheet-writes.ts';
import { field } from './change.ts';

/** "Alle Daten löschen" on /admin (#158): what would go first, then the deletion. */

/** What it would delete, shown before anything happens. */
export async function erasePreview(request: Request) {
	const email = normalizeEmail(field(await request.formData(), 'email'));
	try {
		return { erase: await previewErase(email) };
	} catch (error) {
		if (error instanceof EraseAddressError) return fail(400, { message: t.admin.memberGone });
		console.error('Previewing a deletion failed:', error);
		return fail(503, { message: t.messages.sheetFailed });
	}
}

/** Deletes a member and everything the app keeps about them, after the preview. */
export async function erase(request: Request) {
	const email = normalizeEmail(field(await request.formData(), 'email'));
	try {
		const done = await eraseMember(email);
		await refreshAfterWrite();
		return { saved: true, erased: done.name || done.email };
	} catch (error) {
		if (error instanceof EraseAddressError) return fail(400, { message: t.admin.memberGone });
		const { status, message } = notSaved('Deleting a member', error, t.erase.failed);
		return fail(status, { message });
	}
}
