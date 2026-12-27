import { redirect } from '@sveltejs/kit';
import { albumData, dutyData, exportFileName, kummerData, lendingData, myData, offerData, pollData, practiceListData, rehearsalAskData, storedData, buddyData, takeData, tripData, tripListData } from '#lib/access/my-data.ts';
import { myDuties, myRides } from '#lib/server/duties.ts';
import { myInstrumentLoans } from '#lib/server/lending.ts';
import { myKummer } from '#lib/server/kummer.ts';
import { myAlbum } from '#lib/server/album.ts';
import { myPracticeList } from '#lib/server/practice-list.ts';
import { myRehearsalAsks } from '#lib/server/rehearsal-asks.ts';
import { pollStore } from '#lib/server/polls.ts';
import { tripListsOf, tripStore } from '#lib/server/trips.ts';
import { getStore } from '#lib/server/db/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { orchestra } from '#lib/server/env.ts';
import { getAccessList, getAttendance, getFeedback, getMissingPartsTable, getPartAssignments, getPieceNotes, getRehearsalNotes, getSignups } from '#lib/server/repertoire.ts';
import { buddiesOf } from '#lib/server/buddies.ts';
import { offersBy } from '#lib/server/offers.ts';
import { takesBy } from '#lib/server/takes.ts';
import type { RequestHandler } from './$types';

/** "Meine Daten herunterladen" (#158): the member's own rows from the sheet and from D1, as a JSON file. */
export const GET: RequestHandler = async ({ locals }) => {
	const user = locals.access.user;
	if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
	const email = user.email.trim().toLowerCase();
	const store = getStore();
	const [access, feedback, signups, attendance, pieceNotes, rehearsalNotes, devices, reminders, optOut, tour, practiceOn, practiceDays, marks, polls, drillSharing, drillDays, trips, tripLists, drillProgress, lent, duties, rides, photos, album, grants, missingParts, partAssignments, kummer, practiceList, rehearsalAsks, takes, offers, planted, buddies] = await Promise.all([
		getAccessList({ force: true }),
		getFeedback(),
		getSignups(),
		getAttendance(),
		getPieceNotes(),
		getRehearsalNotes(),
		store.pushOf(email),
		store.remindersOf(email),
		store.mailOptOuts(),
		store.tourOf(email).catch(() => null),
		store.practiceOn(email).catch(() => false),
		store.practiceOf(email).catch(() => []),
		store.marksOf(email).catch(() => []),
		pollStore()?.answersOf(email).catch(() => []) ?? [],
		store.drillSharing(email).catch(() => null),
		store.drillDaysOf([email], '0000-00-00').catch(() => []),
		tripStore()?.participationsOf(email).catch(() => []) ?? [],
		tripListsOf(email),
		store.drillProgressOf(email).catch(() => null),
		myInstrumentLoans(email),
		myDuties(email),
		myRides(email),
		store
			.photoConsentAll()
			.then((all) => all.get(email) ?? null)
			.catch(() => null),
		myAlbum(email),
		store.grantsOf(email).catch(() => []),
		getMissingPartsTable(),
		getPartAssignments(),
		// Not caught: a file that silently lacks messages would claim there are none.
		myKummer(email),
		myPracticeList(email),
		myRehearsalAsks(email),
		takesBy(email),
		offersBy(email),
		store.inForest(email).catch(() => false),
		buddiesOf(email)
	]);
	const member = access?.membersByEmail.get(email);
	const data = myData(
		{ email: user.email, name: member?.name || user.name },
		{
			...access?.tables,
			...feedback?.tables,
			signups: signups?.table,
			attendance: attendance?.table,
			pieceNotes: pieceNotes.table,
			rehearsalNotes: rehearsalNotes.table,
			missingParts: missingParts ?? undefined,
			partAssignments: partAssignments.table
		}
	);
	const body = {
		orchestra: orchestra().name,
		email: user.email,
		exportedAt: new Date().toISOString(),
		about: t.myData.explain,
		data: { ...data, ...storedData(devices, reminders, optOut.has(email), tour, { on: practiceOn, days: practiceDays }, marks), ...pollData(polls), ...tripData(trips), ...lendingData(lent), ...kummerData(kummer.threads, kummer.answers), ...(album ? albumData(album.photos, album.comments, album.titles, album.videos) : {}), ...dutyData(duties, rides), ...tripListData(tripLists.lists, tripLists.kept, tripLists.instruments, tripLists.trips, tripLists.arrangements), ...(photos ? { [t.photos.export]: photos } : {}), ...(grants.length ? { [t.mcp.export.title]: grants.map((grant) => ({ [t.mcp.export.app]: grant.client, [t.mcp.export.address]: grant.redirectHost, [t.mcp.export.scope]: grant.scope, [t.mcp.export.since]: grant.createdAt, [t.mcp.export.used]: grant.usedAt, [t.mcp.export.token]: t.mcp.export.tokenStored })) } : {}), ...practiceListData(practiceList), ...rehearsalAskData(rehearsalAsks), ...takeData(takes), ...offerData(offers), ...buddyData(buddies), ...(planted ? { [t.forest.title]: t.forest.planted } : {}), ...(drillSharing || drillProgress ? { [t.myData.drills]: { ...(drillProgress ? { progress: JSON.parse(drillProgress) } : {}), ...(drillSharing ? { sharing: drillSharing, days: drillDays.map(({ email: _, ...row }) => row) } : {}) } } : {}) }
	};
	return new Response(JSON.stringify(body, null, 2), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'content-disposition': `attachment; filename="${exportFileName(user.email)}"`,
			'cache-control': 'private, no-store'
		}
	});
};
