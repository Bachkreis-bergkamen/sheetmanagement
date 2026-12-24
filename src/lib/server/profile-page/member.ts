import { fail } from '@sveltejs/kit';
import { normalizeEmail, parseStatus } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { readMemberForm, writable } from '#lib/server/members.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { readTab, refreshAfterWrite, SheetLayoutError, updateRecord } from '#lib/server/sheet-writes.ts';
import { signedInEmail } from './signed-in.ts';

/** A member's own details in the sheet. */

/**
 * The member's own row in "Mitglieder", found by the signed-in email: name, instruments,
 * orchestras and status. Groups and rights stay with /admin.
 */
export async function saveMember(locals: App.Locals, request: Request) {
	const email = signedInEmail(locals);
	const form = readMemberForm(await request.formData());
	if ('problem' in form) return fail(400, { message: form.problem });
	try {
		// Only the member's own row, found by the signed-in email.
		const members = await readTab('members');
		const row = members.rows.find((r) => normalizeEmail(r.values.email) === email);
		if (!row) return fail(404, { message: t.profile.gone });
		const name = form.values.name || row.values.name;
		// Only admins make an account a parent's, or a parent's a player's: a parent changes only their name.
		const parent = parseStatus(row.values.status ?? '') === 'eltern';
		const values = parent ? { name } : { ...form.values, name, ...(form.values.status === 'eltern' ? { status: row.values.status ?? '' } : {}) };
		await updateRecord('members', members, row.row, writable(members, values));
		await refreshAfterWrite();
		return { saved: true };
	} catch (error) {
		if (error instanceof SheetLayoutError) return fail(409, { message: error.message });
		const { status, message } = notSaved('Saving a profile', error, t.profile.failed);
		return fail(status, { message });
	}
}
