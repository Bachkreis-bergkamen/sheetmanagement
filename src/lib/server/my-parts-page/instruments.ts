import { normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { choicesFromForm, formatInstruments, playableInstruments } from '#lib/music/my-parts.ts';
import { readTab, refreshAfterWrite, updateRecord } from '#lib/server/sheet-writes.ts';

/**
 * The instruments picked on the page, as text; null without any. Members listed in "Mitglieder"
 * get them saved there too, so they follow them to other devices.
 */
export async function saveInstruments(locals: App.Locals, form: FormData): Promise<string | null> {
	const choices = choicesFromForm(form, playableInstruments(config));
	if (!choices.length) return null;
	const text = formatInstruments(choices, config);
	const user = locals.auth === 'on' && locals.access.member ? locals.access.user : null;
	if (user) {
		try {
			const members = await readTab('members');
			const row = members.rows.find((r) => normalizeEmail(r.values.email) === normalizeEmail(user.email));
			if (row && row.values.instrument !== text) {
				await updateRecord('members', members, row.row, { instrument: text });
				await refreshAfterWrite();
			}
		} catch (error) {
			// The cookie still works; the sheet can be fixed by hand.
			console.error('Saving the instrument in Mitglieder failed:', error);
		}
	}
	return text;
}
