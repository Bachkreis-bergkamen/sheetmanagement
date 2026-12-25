import { fail, redirect, type Cookies } from '@sveltejs/kit';
import { normalizeEmail, parseLinkVersion } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { setPassword, withinAttempts } from '#lib/server/auth/accounts.ts';
import { authConfig, currentSession, startSession } from '#lib/server/auth/index.ts';
import { signOutEverywhere } from '#lib/server/auth/everywhere.ts';
import { passwordProblem, verifyPassword } from '#lib/server/auth/password.ts';
import { isOn } from '#lib/server/env.ts';
import { getStore } from '#lib/server/db/index.ts';
import { linkToken, nextLinkVersion, revokedLinkVersion } from '#lib/server/auth/links.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { readTab, refreshAfterWrite, SheetLayoutError, updateRecord } from '#lib/server/sheet-writes.ts';
import { signedInEmail } from './signed-in.ts';

/** How a member gets in: their password, access link, calendar link and connected apps. */

/**
 * Sets or changes the member's password. Changing one needs the current password, so a
 * session left open somewhere can't take the account over; a forgotten one is reset by email.
 */
export async function changePassword(locals: App.Locals, request: Request, cookies: Cookies, address: string) {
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
			if (!(await withinAttempts(email, address))) return fail(429, { passwordMessage: t.password.signInErrors.limited });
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
}

/**
 * The member's own access link, like the one an admin makes in /admin: "show" the current one
 * again, "new" (ends the old one and its sessions) or "revoke".
 */
export async function changeAccessLink(locals: App.Locals, request: Request, cookies: Cookies, origin: string) {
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
	return { link: `${origin}/auth/link/${await linkToken(email, version, auth.sessionSecret)}` };
}

/** A new link (a higher version) or revoking (the version made negative), on the member's own row. */
async function changeFeed(locals: App.Locals, next: (current: number) => number) {
	const email = signedInEmail(locals);
	if (!isOn('calendarFeed')) return fail(404, { feedMessage: t.error.notFound });
	try {
		const members = await readTab('members');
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

export const renewFeed = (locals: App.Locals) => changeFeed(locals, nextLinkVersion);
export const revokeFeed = (locals: App.Locals) => changeFeed(locals, revokedLinkVersion);

/** Disconnects an app connected over MCP: its tokens stop working at once. Only the member's own. */
export async function disconnectApp(locals: App.Locals, request: Request) {
	const email = signedInEmail(locals);
	const id = String((await request.formData()).get('id') ?? '').slice(0, 100);
	try {
		await getStore().deleteGrant(id, email);
		return { appRevoked: true };
	} catch (error) {
		console.error('Disconnecting an app failed:', error);
		return fail(503, { appMessage: t.mcp.profile.failed });
	}
}

/** Ends the member's sessions on all other devices; this one goes on with a new one. */
export async function endOtherSessions(locals: App.Locals, request: Request, cookies: Cookies) {
	const email = signedInEmail(locals);
	const keep = String((await request.formData()).get('endpoint') ?? '');
	const auth = authConfig();
	const session = await currentSession(cookies);
	try {
		await signOutEverywhere(email, keep);
	} catch (error) {
		console.error('Signing out everywhere failed:', error);
		return fail(503, { everywhereMessage: t.everywhere.failed });
	}
	if (session && auth.mode === 'on') {
		const { email, name, link, pw } = session;
		await startSession(cookies, auth.sessionSecret, { email, name, ...(link !== undefined ? { link } : {}), ...(pw !== undefined ? { pw } : {}) });
	}
	return { everywhereDone: true };
}
