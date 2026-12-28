import { error, json } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { searchImslp } from '#lib/server/imslp.ts';
import { getStore } from '#lib/server/db/index.ts';
import type { RequestHandler } from './$types';

/** One search may ask IMSLP three times; more than this isn't someone looking for a piece. */
const PER_MINUTE = 15;

/**
 * Works on IMSLP for what a member typed (?suche=), for their own scores (/ueben/eigene). Only
 * the works and the way to their pages: the member downloads there, where IMSLP shows each
 * edition's licence, and adds the file on their device. No score passes through the app.
 */
export const GET: RequestHandler = async ({ locals, url }) => {
	const user = locals.access.user;
	if (locals.auth !== 'on' || !user || !locals.access.member) error(403, t.messages.signInFirst);
	const text = (url.searchParams.get('suche') ?? '').trim().slice(0, 120);
	if (text.length < 2) return json([]);
	if ((await getStore().hit(`imslp:${normalizeEmail(user.email)}`, 1)) > PER_MINUTE) error(429, t.ownScores.search.tooMany);
	try {
		return json(await searchImslp(text));
	} catch (cause) {
		console.error('Searching IMSLP failed:', cause instanceof Error ? cause.message : cause);
		error(502, t.imslp.unavailable);
	}
};
