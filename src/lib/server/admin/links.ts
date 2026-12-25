import { fail } from '@sveltejs/kit';
import { normalizeEmail, parseLinkVersion } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { authConfig } from '#lib/server/auth/index.ts';
import { createInvite, inviteUrl, removeInvite } from '#lib/server/auth/invites.ts';
import { signOutEverywhere } from '#lib/server/auth/everywhere.ts';
import { linkToken, nextLinkVersion, revokedLinkVersion } from '#lib/server/auth/links.ts';
import { getAccessList } from '#lib/server/repertoire.ts';
import { readTab, updateRecord } from '#lib/server/sheet-writes.ts';
import { qrPath } from '#lib/tickets/qr.ts';
import { change, field } from './change.ts';

/** Ways in that an admin hands out: a member's personal access link, and invitations. */

/**
 * Personal access links: "show" the current one again, "new" (ends the old one and its
 * sessions) or "revoke". The link is only ever shown to the admin, who sends it themselves.
 */
export async function accessLink(request: Request, origin: string) {
	const auth = authConfig();
	if (auth.mode !== 'on' || !auth.sessionSecret) return fail(400, { message: t.admin.linkUnavailable });
	const data = await request.formData();
	const email = normalizeEmail(field(data, 'email'));
	const mode = field(data, 'mode');
	let version = 0;
	const result = await change(async () => {
		const members = await readTab('members');
		const row = members.rows.find((r) => normalizeEmail(r.values.email) === email);
		if (!row) return t.admin.memberGone;
		const current = parseLinkVersion(row.values.linkVersion);
		if (mode === 'show') {
			// Revoked meanwhile, maybe by another admin: showing must not make a new link (#462).
			if (current <= 0) return t.admin.linkGone;
			version = current;
			return;
		}
		version = mode === 'revoke' ? revokedLinkVersion(current) : nextLinkVersion(current);
		await updateRecord('members', members, row.row, { linkVersion: String(version) });
	});
	if ('status' in result || version <= 0) return result;
	return { ...result, link: { email, url: `${origin}/auth/link/${await linkToken(email, version, auth.sessionSecret)}` } };
}

/** Signs a member out on all their devices, e.g. for someone who lost their phone and can't get in. */
export async function endSessions(request: Request) {
	const email = normalizeEmail(field(await request.formData(), 'email'));
	try {
		if (!(await getAccessList())?.membersByEmail.has(email)) return fail(400, { message: t.admin.memberGone });
		await signOutEverywhere(email);
		return { signedOut: email };
	} catch (error) {
		console.error('Signing a member out everywhere failed:', error);
		return fail(503, { message: t.everywhere.failed });
	}
}

/** A link for someone new, who fills in their own details; shown right away to copy and send. `by`: the admin. */
export async function invite(request: Request, origin: string, by: string) {
	if (authConfig().mode !== 'on') return fail(400, { message: t.admin.linkUnavailable });
	const data = await request.formData();
	const groups = [...new Set(data.getAll('group').map((value) => String(value).trim().slice(0, 100)).filter(Boolean))];
	try {
		const invite = await createInvite({ label: field(data, 'label'), groups: groups.join(', '), by });
		return { invited: { id: invite.id, url: inviteUrl(origin, invite.id) } };
	} catch (error) {
		console.error('Making an invitation failed:', error);
		return fail(503, { message: t.invite.failed });
	}
}

/** A link and QR code for a whole orchestra: whoever uses it waits for approval (auth/joins.ts). */
export async function groupInvite(request: Request, origin: string, by: string) {
	if (authConfig().mode !== 'on') return fail(400, { message: t.admin.linkUnavailable });
	const wanted = field(await request.formData(), 'orchestra');
	const orchestra = config.orchestras.find((name) => name === wanted) ?? '';
	try {
		const invite = await createInvite({ label: '', groups: '', by, group: true, orchestra });
		const url = inviteUrl(origin, invite.id);
		return { groupInvited: { id: invite.id, url, orchestra, qr: qrPath(url) } };
	} catch (error) {
		console.error('Making a group invitation failed:', error);
		return fail(503, { message: t.invite.failed });
	}
}

/** Takes an invitation back before it's used. */
export async function revokeInvite(request: Request) {
	try {
		await removeInvite(field(await request.formData(), 'id'));
		return { inviteRevoked: true };
	} catch (error) {
		console.error('Revoking an invitation failed:', error);
		return fail(503, { message: t.invite.failed });
	}
}
