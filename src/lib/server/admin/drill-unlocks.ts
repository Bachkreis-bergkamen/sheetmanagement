import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { STAGES } from '#lib/practice/drills/progression.ts';
import { getStore } from '#lib/server/db/index.ts';
import { getAccessList } from '#lib/server/repertoire.ts';
import { field } from './change.ts';

/** Opens drills of the Übebereich for a member (#327), or closes those opened before; none clears them. `by`: the admin. */
export async function setDrillUnlocks(request: Request, by: string) {
	const data = await request.formData();
	const email = normalizeEmail(field(data, 'email'));
	const list = await getAccessList();
	if (!list?.membersByEmail.has(email)) return fail(400, { message: t.admin.drillUnlockNoMember });
	const known = new Set<string>(STAGES.flat());
	const cards = data.getAll('card').map(String).filter((card) => known.has(card));
	await getStore().setDrillUnlocks(email, cards, normalizeEmail(by));
	return { saved: true, message: cards.length ? t.admin.drillUnlockSaved(cards.length) : t.admin.drillUnlockCleared };
}
