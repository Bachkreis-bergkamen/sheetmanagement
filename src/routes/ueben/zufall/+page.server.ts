import { error, redirect } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { getCatalog } from '#lib/server/catalog.ts';
import { firstRandom } from '#lib/server/random-piece.ts';
import { forOrchestra } from '#lib/music/flex-tables.ts';
import { getAccessList, getMusicConfig } from '#lib/server/repertoire.ts';
import type { PageServerLoad } from './$types';

/**
 * Starts the random mode: on to a random part in the practice viewer, of the member's instrument
 * or, with ?alle, of any. The page itself only shows when there is nothing to play.
 */
export const load: PageServerLoad = async ({ locals, url }) => {
	const user = locals.access.user;
	// The viewer is for members; everyone else finds the music in the archive.
	if (locals.auth !== 'on' || !user || !locals.access.member) redirect(303, '/stuecke');
	const all = url.searchParams.has('alle');
	const [catalog, access, music] = await Promise.all([getCatalog(), getAccessList(), getMusicConfig()]);
	if (!catalog.ok) error(503, t.messages.archiveUnavailable);
	const member = access?.membersByEmail.get(normalizeEmail(user.email));
	const first = firstRandom(catalog.catalog, member?.instrument ?? '', forOrchestra(music, undefined, member?.orchestras), all);
	if (first) redirect(303, first);
	return { all };
};
