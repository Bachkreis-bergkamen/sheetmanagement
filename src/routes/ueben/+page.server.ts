import { normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { forOrchestra } from '#lib/music/flex-tables.ts';
import { parseInstruments } from '#lib/music/my-parts.ts';
import { totalSeconds } from '#lib/practice/practice.ts';
import { getStore } from '#lib/server/db/index.ts';
import { today } from '#lib/server/members.ts';
import { getLibrary } from '#lib/server/library.ts';
import { practisedConcerts, programFor } from '#lib/server/my-concerts.ts';
import { getAccessList, getMusicConfig } from '#lib/server/repertoire.ts';
import { nextRehearsalPieces } from '#lib/server/next-rehearsal.ts';
import { listedPieces, practiceListOf } from '#lib/server/practice-list.ts';
import { boardFor, sharingState } from '#lib/server/drills.ts';
import type { PageServerLoad } from './$types';

/**
 * The Übebereich (#300, #315): drills that run in the browser. The server says whose progress
 * to load from the device (a copy of it is synced through /api/ueben/fortschritt, so it follows
 * the member to their other devices), which instruments the member plays (so the drills start in
 * the right clef) and whether their time counts for the practice tree; the microphone never
 * reaches it. Besides, what the member chose to share (a summary per day, see
 * sharing.ts) and, when they're on it, this week's board.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.access.user;
	const signedIn = locals.auth === 'on' && !!user && !!locals.access.member;
	const email = user ? normalizeEmail(user.email) : null;
	const [access, practising] = await Promise.all([
		user ? getAccessList().catch(() => null) : null,
		signedIn && email ? getStore().practiceOn(email).catch(() => false) : false
	]);
	const member = email ? access?.membersByEmail.get(email) : undefined;
	// The practice tree's total, shown on the page: only the member's own, and only with practice time on.
	const practised = signedIn && email && practising ? await getStore().practiceOf(email).catch(() => null) : null;
	const treeSeconds = practised && totalSeconds(practised);
	const state = signedIn && email && access && !locals.access.parent?.only ? await sharingState(access, email).catch(() => null) : null;
	const board = state && email && access ? await boardFor(access, email, state).catch(() => null) : null;
	// Drills an administrator opened for this member (#327), on top of what their progress opens.
	const granted = email && locals.access.member ? await getStore().drillUnlocksOf(email).catch(() => []) : [];
	// The programme being rehearsed now, one click on from the daily round: the next concert with one, or the last between two seasons.
	const library = member ? await getLibrary().catch(() => null) : null;
	const next = library ? practisedConcerts(library, member)[0] : undefined;
	const program = next ? { title: next.title, pieces: programFor(next, member).length, url: `/meine-noten?konzert=${encodeURIComponent(next.id)}` } : null;
	// The pieces they marked on "Meine Noten" to work on (#603).
	const [listedIds, music] = library && member ? await Promise.all([practiceListOf(locals).then((ids) => ids ?? []), getMusicConfig()]) : [[], null];
	const listed = library && member && music ? listedPieces(library, listedIds, member.instrument ?? '', forOrchestra(music, undefined, member.orchestras)) : [];
	// What the next rehearsal is about; the page works without it.
	const rehearsal =
		library && member && music
			? await nextRehearsalPieces(library, locals, member, listedIds, music).catch((cause) => {
					console.error('Reading the next rehearsal for the Übebereich failed:', cause);
					return null;
				})
			: null;
	return {
		listed,
		rehearsal,
		// Progress is kept per account on the device, so a shared device keeps each member's own.
		account: email ?? 'guest',
		// A signed-in member's progress also goes to the server, for their other devices.
		synced: signedIn,
		instruments: parseInstruments(member?.instrument ?? '', config).map((choice) => choice.instrument),
		// Time in the rounds goes to practice time (the tree) only when the member records it; null without an account.
		practising: signedIn ? practising : null,
		treeSeconds,
		practisedToday: !!practised?.some(({ day, seconds }) => day === today() && seconds > 0),
		// Null without an account: sharing needs someone signed in.
		sharing: state ? { chosen: state.chosen, effective: state.effective, child: state.child, consented: state.consented } : null,
		board,
		granted,
		program
	};
};
