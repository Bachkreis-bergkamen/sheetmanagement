import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { refreshAfterWrite, SheetLayoutError } from '#lib/server/sheet-writes.ts';

/** What the forms on /admin share: running one change, reading its fields, comparing who a right is for. */

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Runs one change; layout problems in the sheet become a message instead of a crash. */
export async function change(work: () => Promise<string | void>) {
	try {
		const problem = await work();
		if (problem) return fail(400, { message: problem });
		await refreshAfterWrite();
		return { saved: true };
	} catch (error) {
		if (error instanceof SheetLayoutError) {
			return fail(409, { message: `${error.message} ${t.messages.runSetup(t.status.setupData)}` });
		}
		const { status, message } = notSaved('Changing members or rights', error, t.messages.sheetFailed);
		return fail(status, { message });
	}
}

/** The rows of "Mitglieder" and "Rechte" as the lockout check reads them (#468). */
export const valuesOf = <V>(table: { rows: { row: number; values: V }[] }, without: number[] = []) =>
	table.rows.filter((row) => !without.includes(row.row)).map((row) => row.values);

export const field = (data: FormData, name: string) => String(data.get(name) ?? '').trim().slice(0, 200);

/** Rights apply to an email address or a group name. */
export const whoKey = (who: string) => (who.includes('@') ? normalizeEmail(who) : normalize(who));
