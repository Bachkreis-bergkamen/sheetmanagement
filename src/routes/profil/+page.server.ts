import { fail, redirect, type Cookies } from '@sveltejs/kit';
import { currentStatus, normalizeEmail, parseLinkVersion, parseStatus } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { commonInstruments, parseInstruments, playableInstruments } from '#lib/music/my-parts.ts';
import { formatDay } from '#lib/events/format.ts';
import { instrumentDetails, instrumentName } from '#lib/lending/lending.ts';
import { addDays, myInstrumentLoans } from '#lib/server/lending.ts';
import { jobTime } from '#lib/duties/duties.ts';
import { askLonger, confirmReceipt } from '#lib/server/lending-wishes.ts';
import { myDuties } from '#lib/server/duties.ts';
import { answerPhotos, photoConsents } from '#lib/server/photos.ts';
import { answerOf, parentsOf } from '#lib/parents/photos.ts';
import { readMemberForm, today, writable } from '#lib/server/members.ts';
import { getAccessList } from '#lib/server/repertoire.ts';
import { setPassword, withinAttempts } from '#lib/server/auth/accounts.ts';
import { authConfig, currentSession, startSession } from '#lib/server/auth/index.ts';
import { savedAccounts } from '#lib/server/auth/saved.ts';
import { passwordProblem, verifyPassword } from '#lib/server/auth/password.ts';
import { feedToken } from '#lib/server/auth/feed.ts';
import { isDemo, isOn } from '#lib/server/env.ts';
import { getStore } from '#lib/server/db/index.ts';
import { vapidKeys } from '#lib/server/push/index.ts';
import { mailReady } from '#lib/server/mail/index.ts';
import { linkToken, nextLinkVersion, revokedLinkVersion } from '#lib/server/auth/links.ts';
import { readOutcome } from '#lib/tour/tour.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { readTab, refreshAfterWrite, SheetLayoutError, updateRecord } from '#lib/server/sheet-writes.ts';
import type { Actions, PageServerLoad } from './$types';

/** A member's own row in "Mitglieder": name, instruments, orchestras and status. Groups and rights stay with /admin. */
export const load: PageServerLoad = async ({ locals, url, cookies }) => {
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
};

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
	return (await myInstrumentLoans(email))
		.filter(({ loan }) => !loan.returned)
		.map(({ loan, instrument }) => ({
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
			declined: loan.declined && { due: date(loan.declined.due), note: loan.declined.note }
		}));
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
async function password(email: string, cookies: import('@sveltejs/kit').Cookies) {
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
async function practice(email: string) {
	const store = getStore();
	const member = normalizeEmail(email);
	try {
		const [on, days, marks] = await Promise.all([store.practiceOn(member), store.practiceOf(member), store.marksOf(member)]);
		// Notes in the parts (practice viewer): in how many parts, for deleting them all.
		return { on, days, today: today(), markedParts: new Set(marks.map((page) => page.file)).size };
	} catch (error) {
		console.error('Loading practice time failed:', error);
		return null;
	}
}

/** A new link (a higher version) or revoking (the version made negative), on the member's own row. */
async function changeFeed(locals: App.Locals, next: (current: number) => number) {
	const user = locals.access.user;
	if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
	if (!isOn('calendarFeed')) return fail(404, { feedMessage: t.error.notFound });
	try {
		const members = await readTab('members');
		const email = normalizeEmail(user.email);
		const row = members.rows.find((r) => normalizeEmail(r.values.email) === email);
		if (!row) return fail(404, { feedMessage: t.profile.gone });
		const current = Number.parseInt(row.values.feedVersion, 10) || 0;
		await updateRecord('members', members, row.row, { feedVersion: String(next(current)) });
		await refreshAfterWrite();
		return { feedSaved: true };
	} catch (error) {
		if (error instanceof SheetLayoutError) return fail(409, { feedMessage: t.feed.notSetUp });
		const { status, message } = notSaved('Changing a calendar link', error, t.feed.failed);
		return fail(status, { feedMessage: message });
	}
}

export const actions: Actions = {
	/**
	 * Sets or changes the member's password. Changing one needs the current password, so a
	 * session left open somewhere can't take the account over; a forgotten one is reset by email.
	 */
	password: async ({ locals, request, cookies, getClientAddress }) => {
		const user = locals.access.user;
		const auth = authConfig();
		if (auth.mode === 'off' || !user) redirect(303, '/anmelden');
		// The account of the address they signed in with, which may be another of theirs (#190).
		const email = normalizeEmail(user.signedInAs ?? user.email);
		const data = await request.formData();
		const next = String(data.get('password') ?? '');
		const problem = passwordProblem(next, String(data.get('repeat') ?? ''));
		if (problem) return fail(400, { passwordProblem: problem });
		try {
			const account = await getStore().accountOf(email);
			if (account) {
				if (!(await withinAttempts(email, getClientAddress()))) return fail(429, { passwordMessage: t.password.signInErrors.limited });
				if (!(await verifyPassword(String(data.get('current') ?? ''), account.passwordHash))) {
					return fail(400, { passwordMessage: t.password.wrongCurrent });
				}
			}
			const stamp = await setPassword(email, next);
			// Signed in with the old password: this session goes on with the new one, all others end.
			const session = await currentSession(cookies);
			if (session?.pw !== undefined) await startSession(cookies, auth.sessionSecret, { email: session.email, name: session.name, pw: stamp });
			return { passwordSaved: true };
		} catch (error) {
			console.error('Setting a password failed:', error);
			return fail(503, { passwordMessage: t.password.failed });
		}
	},

	/**
	 * The member's own access link, like the one an admin makes in /admin: "show" the current one
	 * again, "new" (ends the old one and its sessions) or "revoke".
	 */
	link: async ({ locals, request, cookies, url }) => {
		const user = locals.access.user;
		const auth = authConfig();
		if (auth.mode === 'off' || !user) redirect(303, '/anmelden');
		if (!auth.sessionSecret) return fail(400, { linkMessage: t.admin.linkUnavailable });
		const mode = String((await request.formData()).get('mode') ?? '');
		if (mode !== 'show' && mode !== 'new' && mode !== 'revoke') return fail(400, { linkMessage: t.messages.badRequest });
		const email = normalizeEmail(user.email);
		let version: number;
		try {
			const members = await readTab('members');
			const row = members.rows.find((r) => normalizeEmail(r.values.email) === email);
			if (!row) return fail(404, { linkMessage: t.profile.gone });
			const current = parseLinkVersion(row.values.linkVersion);
			if (mode === 'show' && current > 0) version = current;
			else {
				version = mode === 'revoke' ? revokedLinkVersion(current) : nextLinkVersion(current);
				await updateRecord('members', members, row.row, { linkVersion: String(version) });
				await refreshAfterWrite();
			}
		} catch (error) {
			if (error instanceof SheetLayoutError) return fail(409, { linkMessage: t.feed.notSetUp });
			const { status, message } = notSaved('Changing an access link', error, t.feed.failed);
			return fail(status, { linkMessage: message });
		}
		// Signed in with the old link: this session goes on with the new one.
		const session = await currentSession(cookies);
		if (session?.link !== undefined && version > 0) await startSession(cookies, auth.sessionSecret, { email: session.email, name: session.name, link: version });
		if (version <= 0) return { linkRevoked: true };
		return { link: `${url.origin}/auth/link/${await linkToken(email, version, auth.sessionSecret)}` };
	},

	feed: ({ locals }) => changeFeed(locals, nextLinkVersion),
	feedRevoke: ({ locals }) => changeFeed(locals, revokedLinkVersion),

	/** Disconnects an app connected over MCP: its tokens stop working at once. Only the member's own. */
	appRevoke: async ({ locals, request }) => {
		const user = locals.access.user;
		if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
		const id = String((await request.formData()).get('id') ?? '').slice(0, 100);
		try {
			await getStore().deleteGrant(id, normalizeEmail(user.email));
			return { appRevoked: true };
		} catch (error) {
			console.error('Disconnecting an app failed:', error);
			return fail(503, { appMessage: t.mcp.profile.failed });
		}
	},

	/** Asks to keep a lent instrument longer (#549). */
	/** The borrower has the instrument, in the state noted (#296). */
	confirmLoan: ({ locals, request }) => confirmReceipt(locals, request),
	keepLonger: ({ locals, request }) => {
		if (locals.auth === 'off' || !locals.access.user) redirect(303, '/anmelden');
		return askLonger(locals, request);
	},

	/** Turns reminders by email off or on again; kept in the store, not the sheet. */
	mail: async ({ locals, request }) => {
		const user = locals.access.user;
		if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
		const off = (await request.formData()).get('off') === 'true';
		try {
			await getStore().setMailOptOut(normalizeEmail(user.email), off);
			return { mailSaved: true };
		} catch (error) {
			console.error('Changing email reminders failed:', error);
			return fail(503, { mailMessage: t.email.profileFailed });
		}
	},

	/** Whether the member may appear in the orchestra's photos and videos (#299); not for a young player with parents. */
	photos: async ({ locals, request }) => {
		const user = locals.access.user;
		if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
		const allowed = (await request.formData()).get('allowed');
		if (allowed !== 'yes' && allowed !== 'no') return fail(400, { photoMessage: t.photos.failed });
		const email = normalizeEmail(user.email);
		try {
			if (!(await answerPhotos(email, email, allowed === 'yes'))) return fail(403, { photoMessage: t.photos.byParents });
			return { photoSaved: true };
		} catch (error) {
			console.error('Saving a photo consent failed:', error);
			return fail(503, { photoMessage: t.photos.failed });
		}
	},

	/** Practice time on or off; turning it off keeps what was recorded until it's deleted. */
	practice: async ({ locals, request }) => {
		const user = locals.access.user;
		if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
		const on = (await request.formData()).get('on') === 'true';
		try {
			await getStore().setPracticeOn(normalizeEmail(user.email), on);
			return { practiceSaved: true };
		} catch (error) {
			console.error('Changing practice time failed:', error);
			return fail(503, { practiceMessage: t.practice.failed });
		}
	},

	/** Forgets all of the member's own practice time. */
	practiceDelete: async ({ locals }) => {
		const user = locals.access.user;
		if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
		try {
			await getStore().deletePractice(normalizeEmail(user.email));
			return { practiceDeleted: true };
		} catch (error) {
			console.error('Deleting practice time failed:', error);
			return fail(503, { practiceMessage: t.practice.failed });
		}
	},

	/** Forgets all of the member's own notes in the parts. */
	marksDelete: async ({ locals }) => {
		const user = locals.access.user;
		if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
		try {
			await getStore().deleteMarks(normalizeEmail(user.email));
			return { marksDeleted: true };
		} catch (error) {
			console.error('Deleting notes failed:', error);
			return fail(503, { practiceMessage: t.practice.failed });
		}
	},

	/** How the tour ended (finished or skipped), so it isn't offered again; kept in the store, like the opt-out. */
	tour: async ({ locals, request }) => {
		const user = locals.access.user;
		if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
		const outcome = readOutcome((await request.formData()).get('outcome'));
		if (!outcome) return fail(400, { tourSaved: false });
		try {
			await getStore().setTour(normalizeEmail(user.email), outcome);
			return { tourSaved: true };
		} catch (error) {
			console.error('Saving the tour state failed:', error);
			return fail(503, { tourSaved: false });
		}
	},

	save: async ({ locals, request }) => {
		const user = locals.access.user;
		if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
		const form = readMemberForm(await request.formData());
		if ('problem' in form) return fail(400, { message: form.problem });
		try {
			// Only the member's own row, found by the signed-in email.
			const members = await readTab('members');
			const email = normalizeEmail(user.email);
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
};
