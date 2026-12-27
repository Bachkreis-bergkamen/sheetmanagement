import { redirect, type Cookies } from '@sveltejs/kit';
import { currentStatus, normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { commonInstruments, parseInstruments, playableInstruments } from '#lib/music/my-parts.ts';
import { formatDay } from '#lib/events/format.ts';
import { instrumentDetails, instrumentName } from '#lib/lending/lending.ts';
import type { InstrumentPhoto } from '#lib/lending/photos.ts';
import { addDays } from '#lib/days.ts';
import { lendingStore, myInstrumentLoans } from '#lib/server/lending.ts';
import { instrumentPhotoFiles } from '#lib/server/lending-photos.ts';
import { jobTime } from '#lib/duties/duties.ts';
import { myDuties } from '#lib/server/duties.ts';
import { photoConsents } from '#lib/server/photos.ts';
import { answerOf, parentsOf } from '#lib/parents/photos.ts';
import { today } from '#lib/server/members.ts';
import { getAccessList } from '#lib/server/repertoire.ts';
import { authConfig, currentSession } from '#lib/server/auth/index.ts';
import { savedAccounts } from '#lib/server/auth/saved.ts';
import { feedToken } from '#lib/server/auth/feed.ts';
import { isDemo, isOn } from '#lib/server/env.ts';
import { getStore } from '#lib/server/db/index.ts';
import { vapidKeys } from '#lib/server/push/index.ts';
import { mailReady } from '#lib/server/mail/index.ts';

/** What the profile shows a member: their own row in "Mitglieder", their loans, duties, devices and choices. */

export async function profileView(locals: App.Locals, url: URL, cookies: Cookies) {
	const user = locals.access.user;
	if (locals.auth === 'off' || !user) redirect(303, '/meine-noten');
	const list = await getAccessList();
	const member = list?.membersByEmail.get(normalizeEmail(user.email));
	const accounts = await deviceAccounts(cookies);
	if (!member) return { member: null, email: user.email, accounts };
	return {
		email: member.email,
		accounts,
		member: {
			name: member.name,
			choices: parseInstruments(member.instrument ?? '', config),
			orchestras: member.orchestras,
			status: member.status,
			pausedUntil: member.pausedUntil,
			current: currentStatus(member, today()),
			groups: member.groups
		},
		feed: await feed(member.email, member.feedVersion, !!list?.tables.members?.missing.includes('feedVersion'), url.origin),
		// The password belongs to the address they signed in with, maybe another of theirs (#190).
		password: await password(user.signedInAs ?? member.email, cookies),
		accessLink: accessLink(member.linkVersion, !!list?.tables.members?.missing.includes('linkVersion'), !!locals.access.viaLink),
		push: await push(member.email),
		apps: await connectedApps(user.email, url.origin),
		mail: await mail(member.email),
		practice: await practice(member.email),
		lent: await lent(member.email),
		duties: await upcomingDuties(member.email),
		// Photos and videos (#299): their own answer; a young player's parents give it on /eltern.
		photos:
			member.status === 'eltern'
				? null
				: { answer: answerOf((await photoConsents()).get(member.email)), byParents: parentsOf(member.email, list?.members ?? []).length > 0 },
		instruments: playableInstruments(config),
		common: commonInstruments(config),
		orchestras: config.orchestras
	};
}

/**
 * The AI assistants connected over MCP (docs/wiki/MCP.md), by the address the member signed in
 * with, as the consent stored them. Null while the orchestra hasn't turned the feature on.
 */
async function connectedApps(email: string, origin: string) {
	if (!isOn('mcp')) return null;
	const grants = await getStore()
		.grantsOf(normalizeEmail(email))
		.catch((error) => (console.error('Loading the connected apps failed:', error), []));
	return {
		url: `${origin}/mcp`,
		list: grants.map((grant) => ({
			id: grant.id,
			name: grant.client,
			host: grant.redirectHost,
			write: grant.scope.split(' ').includes('write'),
			since: formatDay(grant.createdAt.slice(0, 10), config.locale),
			used: formatDay(grant.usedAt.slice(0, 10), config.locale)
		}))
	};
}

/** The jobs this member took for dates from today on (#298), the next first. */
async function upcomingDuties(email: string) {
	const day = today();
	return (await myDuties(email))
		.filter(({ slot }) => slot.eventDay >= day)
		.map(({ slot }) => ({
			id: slot.id,
			task: slot.task,
			event: slot.eventTitle,
			day: formatDay(slot.eventDay, config.locale),
			time: jobTime(slot, t.duties.startsAt),
			href: `/kalender/${encodeURIComponent(slot.eventId)}/dienste`
		}));
}

/** The orchestra's instruments this member has right now (#296). */
async function lent(email: string) {
	const date = (day: string) => formatDay(day, config.locale);
	const loans = (await myInstrumentLoans(email)).filter(({ loan }) => !loan.returned);
	const photos = await photosOf(loans.map(({ instrument }) => instrument.id));
	return loans.map(({ loan, instrument }) => ({
		id: loan.id,
		name: instrumentName(instrument),
		details: instrumentDetails(instrument),
		accessories: instrument.accessories,
		from: date(loan.from),
		due: loan.due ? date(loan.due) : undefined,
		// Only a loan with a return date can be asked to go on longer (#549).
		wishFrom: loan.due && addDays(loan.due > today() ? loan.due : today(), 1),
		handover: loan.handover,
		confirmed: loan.confirmed && date(loan.confirmed),
		wish: loan.wish && date(loan.wish.due),
		declined: loan.declined && { due: date(loan.declined.due), note: loan.declined.note },
		photos: (photos.get(instrument.id) ?? []).map((photo) => ({ id: photo.id, day: date(photo.day), note: photo.note }))
	}));
}

/** How the lent instruments looked (#296), by instrument; none when that can't be read. */
async function photosOf(instruments: string[]): Promise<Map<string, InstrumentPhoto[]>> {
	const store = instruments.length && instrumentPhotoFiles() ? await lendingStore() : null;
	if (!store) return new Map();
	try {
		return new Map(await Promise.all(instruments.map(async (id) => [id, await store.photos(id)] as const)));
	} catch (cause) {
		console.error('Reading the photos of lent instruments failed:', cause);
		return new Map();
	}
}

/** The accounts kept on this device for switching (saved.ts), without their tokens; null in the demo. */
async function deviceAccounts(cookies: Cookies) {
	const auth = authConfig();
	if (auth.mode !== 'on' || auth.problems.length || isDemo()) return null;
	return (await savedAccounts(cookies, auth.sessionSecret)).map(({ email, name }) => ({ email, name }));
}

/** The personal calendar link (#122): its address while valid, else whether one can be made. */
async function feed(email: string, version: number, missingColumn: boolean, origin: string) {
	const auth = authConfig();
	if (auth.mode !== 'on' || !isOn('calendarFeed')) return null;
	if (missingColumn) return { state: 'not-set-up' as const };
	if (version < 1) return { state: 'none' as const };
	const url = `${origin}/kalender/${await feedToken(email, version, auth.sessionSecret)}.ics`;
	return { state: 'active' as const, url, webcal: url.replace(/^https?:/, 'webcal:') };
}

/** Email and password sign-in: whether the member has a password, and signed in with it now. */
async function password(email: string, cookies: Cookies) {
	if (authConfig().mode !== 'on') return null;
	const account = await getStore()
		.accountOf(email)
		.catch(() => undefined);
	if (account === undefined) return null;
	return { has: !!account, current: (await currentSession(cookies))?.pw !== undefined };
}

/** The personal access link: members make, renew and revoke their own; the address is only shown right after. */
function accessLink(version: number, missingColumn: boolean, viaLink: boolean) {
	if (authConfig().mode !== 'on') return null;
	if (missingColumn) return { state: 'not-set-up' as const, viaLink };
	return { state: version > 0 ? ('active' as const) : ('none' as const), viaLink };
}

/** Notifications (#157): the key the browser subscribes with, and the member's devices; null while not set up. */
async function push(email: string) {
	const keys = vapidKeys();
	if (!keys) return null;
	const devices = await getStore()
		.pushOf(email)
		.catch(() => []);
	return { publicKey: keys.publicKey, endpoints: devices.map((device) => device.endpoint) };
}

/** Reminders by email (#123): whether they're on for this member; null while no account sends mail. */
async function mail(email: string) {
	if (!(await mailReady())) return null;
	const off = await getStore()
		.mailOptOuts()
		.then((optOut) => optOut.has(email))
		.catch(() => false);
	return { off };
}

/** Practice time: whether it's on and the member's own days; only ever loaded for the signed-in member. */
export async function practice(email: string) {
	const store = getStore();
	const member = normalizeEmail(email);
	try {
		const [on, days, marks, planted] = await Promise.all([store.practiceOn(member), store.practiceOf(member), store.marksOf(member), store.inForest(member)]);
		// Notes in the parts (practice viewer): in how many parts, for deleting them all.
		return { on, days, planted, today: today(), markedParts: new Set(marks.map((page) => page.file)).size };
	} catch (error) {
		console.error('Loading practice time failed:', error);
		return null;
	}
}
