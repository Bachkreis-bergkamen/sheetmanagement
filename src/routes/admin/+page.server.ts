import { fail } from '@sveltejs/kit';
import {
	currentStatus,
	formatRoles,
	memberAddresses,
	missingRoles,
	normalizeEmail,
	parseEmailList,
	locksOutManagers,
	parseLinkVersion,
	planApproval,
	planRoleRights,
	resolveAccess,
	RIGHTS,
	roleRights,
	parseRoles,
	splitGroups,
	type Right,
	type Role
} from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { authConfig, requireRight } from '#lib/server/auth/index.ts';
import { EraseAddressError, eraseMember, previewErase } from '#lib/server/erase.ts';
import { config } from '#lib/config/index.ts';
import { splitNames } from '#lib/music/instrument-groups.ts';
import { commonInstruments, parseInstruments, playableInstruments } from '#lib/music/my-parts.ts';
import { readMemberForm, today, writable } from '#lib/server/members.ts';
import { linkToken, nextLinkVersion, revokedLinkVersion } from '#lib/server/auth/links.ts';
import { createInvite, INVITE_DAYS, inviteUrl, openInvites, removeInvite } from '#lib/server/auth/invites.ts';
import { getAccessList, getInstrumentGroups } from '#lib/server/repertoire.ts';
import { appendRecords, deleteRows, ensureColumns, readTab, refreshAfterWrite, SheetLayoutError, updateRecord } from '#lib/server/sheet-writes.ts';
import { requireSetting } from '#lib/server/services.ts';
import { getStore } from '#lib/server/db/index.ts';
import { STAGES } from '#lib/practice/drills/progression.ts';
import { isOn } from '#lib/server/env.ts';
import type { Actions, PageServerLoad } from './$types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.auth === 'off') return { state: 'off' as const };
	requireRight(locals, 'mitglieder.verwalten');

	const [list, groups] = await Promise.all([getAccessList(), getInstrumentGroups()]);
	const day = today();
	const auth = authConfig();
	let sheetUrl: string | undefined;
	try {
		sheetUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(requireSetting('REPERTOIRE_SHEET_ID'))}/edit`;
	} catch {
		// Not configured: no link.
	}
	const ready = !!(list?.tables.members && list.tables.rights && list.tables.requests);
	return {
		// Drills opened for members by hand (#327), when the Übebereich is on.
		drillUnlocks: isOn('drills') ? Object.fromEntries(await getStore().drillUnlocksAll().catch(() => new Map<string, string[]>())) : null,
		invites: await invites(auth, url.origin, !!locals.app),
		inviteDays: INVITE_DAYS,
		state: ready ? ('ready' as const) : ('not-set-up' as const),
		sheetUrl,
		bootstrapAdmins: auth.mode === 'on' ? auth.bootstrapAdmins : [],
		requests: list?.requests.map(({ email, name, requestedAt }) => ({ email, name, requestedAt })) ?? [],
		members:
			list?.members.map(({ email, name, instrument, groups, roles, orchestras, status, pausedUntil, linkVersion, children, aliases }) => {
				return {
					email,
					name,
					instrument,
					// For the edit form: the instruments as picked from the list.
					choices: parseInstruments(instrument ?? '', config),
					groups,
					// Each role with the orchestras this person holds it for (#305); none: all.
					roles,
					// A parent's children, by name, as the edit form shows them.
					children: children.map((child) => list!.membersByEmail.get(child)?.name ?? child),
					// Other addresses they sign in with (#190).
					aliases,
					orchestras,
					status,
					pausedUntil,
					// A pause whose date has passed already counts as active.
					current: currentStatus({ status, pausedUntil }, day),
					// Personal access link: "active", "revoked" or none.
					link: linkVersion > 0 ? ('active' as const) : linkVersion < 0 ? ('revoked' as const) : null,
					// What they may do, from their own grants and their groups'.
					rights: [...resolveAccess({ email, name }, list, auth.mode === 'on' ? auth.bootstrapAdmins : []).rights].filter(
						(right) => right !== 'ansehen'
					)
				};
			}) ?? [],
		groups: list?.groups.map(({ name, description }) => ({ name, description })) ?? [],
		// Roles: the groups with their rights and how many members have them.
		roles: list
			? [...roleRights(list)].map(([name, rights]) => ({
					name,
					description: list.groups.find((group) => group.name === name)?.description,
					rights,
					members: list.members.filter((member) => member.groups.some((g) => normalize(g) === normalize(name))).length
				}))
			: [],
		missingRoles: missingRoles(config.roles ?? [], list?.groups ?? []).map(({ name }) => name),
		// Rights given to one person, or to a group name that isn't in "Gruppen".
		grants:
			list?.grants
				.filter(({ who }) => who.includes('@') || !list.groups.some((group) => normalize(group.name) === normalize(who)))
				.map(({ who, right }) => ({ who, right })) ?? [],
		rights: RIGHTS.map((right) => ({ right, label: t.rights[right] })),
		// The sheet's groups, or the preset's while the tab is empty.
		instrumentGroups: groups
			? { own: true, unknown: groups.unknown, rows: groups.groups.map(({ row, part, players, mutual, note }) => ({ row, part, players, mutual, note })) }
			: {
					own: false,
					unknown: [],
					rows: Object.entries(config.sharedParts ?? {}).map(([part, players]) => ({ row: 0, part, players, mutual: false, note: '' }))
				},
		instruments: config.instruments.filter((instrument) => !instrument.voice).map((instrument) => instrument.name),
		playable: playableInstruments(config),
		common: commonInstruments(config),
		orchestras: config.orchestras
	};
};

/**
 * Open invitation links, with their address: an admin may copy one again. Null while sign-in
 * is off or the store (D1) isn't there, since joining needs a password account. An invitation's
 * id is its key: an app acting for an admin (locals.app, docs/wiki/API.md) sees that there are
 * invitations, never the ids, so it can't get a way in.
 */
async function invites(auth: ReturnType<typeof authConfig>, origin: string, forApp: boolean) {
	if (auth.mode !== 'on') return null;
	try {
		await getStore().accountOf('');
		return (await openInvites()).map(({ id, label, groups, expiresAt }, index) =>
			forApp ? { id: `withheld-${index + 1}`, label, groups, expiresAt, url: '' } : { id, label, groups, expiresAt, url: inviteUrl(origin, id) }
		);
	} catch {
		return null;
	}
}

/** Runs one change; layout problems in the sheet become a message instead of a crash. */
async function change(locals: App.Locals, work: () => Promise<string | void>) {
	requireRight(locals, 'mitglieder.verwalten');
	try {
		const problem = await work();
		if (problem) return fail(400, { message: problem });
		await refreshAfterWrite();
		return { saved: true };
	} catch (error) {
		if (error instanceof SheetLayoutError) {
			return fail(409, { message: `${error.message} ${t.messages.runSetup(t.status.setupSheet)}` });
		}
		console.error('Changing members or rights failed:', error);
		return fail(503, { message: t.messages.sheetFailed });
	}
}

/**
 * The roles ticked on a member, each with the orchestras ticked for it (#305): "group" names the
 * role, "orchestra:<role>" its orchestras, in the configured order. None ticked: all orchestras.
 */
function rolesFromForm(data: FormData): Role[] {
	const names = [...new Set(data.getAll('group').map((value) => String(value).replace(/[(),;]/g, '').trim().slice(0, 100)).filter(Boolean))];
	return names.map((name) => {
		const ticked = new Set(data.getAll(`orchestra:${name}`).map(String));
		const orchestras = config.orchestras.filter((orchestra) => ticked.has(orchestra));
		// Every orchestra ticked is the same as none: the role holds for all of them.
		return { name, orchestras: orchestras.length === config.orchestras.length ? [] : orchestras };
	});
}

/** The rows of "Mitglieder" and "Rechte" as the lockout check reads them (#468). */
const valuesOf = <V>(table: { rows: { row: number; values: V }[] }, without: number[] = []) =>
	table.rows.filter((row) => !without.includes(row.row)).map((row) => row.values);

const field = (data: FormData, name: string) => String(data.get(name) ?? '').trim().slice(0, 200);

/** Rights apply to an email address or a group name. */
const whoKey = (who: string) => (who.includes('@') ? normalizeEmail(who) : normalize(who));

/** One request ("email") or all shown at once (several "email" fields). */
const emails = (data: FormData) => data.getAll('email').map((value) => normalizeEmail(String(value).slice(0, 200))).filter(Boolean);

/**
 * A member's other addresses (#190) as typed in /admin: each a valid address, and none that
 * already leads to someone else, as their own or as another of theirs. A problem as text.
 */
function checkAliases(text: string, email: string, members: { rows: { values: { email: string; name: string; aliases: string } }[] }): string[] | string {
	const typed = text.split(/[,;\s]+/).filter(Boolean);
	const wrong = typed.find((address) => !EMAIL.test(normalizeEmail(address)));
	if (wrong) return t.admin.aliasInvalid(wrong);
	const aliases = [...new Set(typed.map(normalizeEmail))].filter((alias) => alias !== email);
	for (const alias of aliases) {
		const owner = members.rows.find(
			({ values: v }) => normalizeEmail(v.email) !== email && (normalizeEmail(v.email) === alias || parseEmailList(v.aliases).includes(alias))
		);
		if (owner) return t.admin.aliasTaken(alias, owner.values.name || owner.values.email);
	}
	return aliases;
}

async function approve(list: string[]) {
	const [members, requests] = await Promise.all([readTab('members'), readTab('requests')]);
	// Aliases count as taken too: a new row with a member's other address would take that sign-in (#461).
	const plan = planApproval(
		[...memberAddresses(members.rows.map((row) => row.values))],
		requests.rows.map((row) => ({ row: row.row, email: row.values.email, name: row.values.name })),
		list
	);
	if (!plan.remove.length) return t.admin.requestGone;
	if (plan.add.length) await appendRecords('members', members, plan.add);
	await deleteRows('requests', requests, plan.remove);
}

async function decline(list: string[]) {
	const wanted = new Set(list);
	const requests = await readTab('requests');
	await deleteRows(
		'requests',
		requests,
		requests.rows.filter((row) => wanted.has(normalizeEmail(row.values.email))).map((row) => row.row)
	);
}

export const actions: Actions = {
	approve: ({ request, locals }) => change(locals, async () => approve(emails(await request.formData()))),
	decline: ({ request, locals }) => change(locals, async () => decline(emails(await request.formData()))),

	addMember: ({ request, locals }) =>
		change(locals, async () => {
			const data = await request.formData();
			const email = normalizeEmail(field(data, 'email'));
			if (!EMAIL.test(email)) return t.admin.invalidEmail;
			const members = await readTab('members');
			if (members.rows.some((row) => normalizeEmail(row.values.email) === email || parseEmailList(row.values.aliases).includes(email))) return t.admin.exists;
			await appendRecords('members', members, [
				{
					email,
					name: field(data, 'name'),
					instrument: field(data, 'instrument'),
					groups: formatRoles(parseRoles(field(data, 'groups')))
				}
			]);
		}),

	editMember: ({ request, locals }) =>
		change(locals, async () => {
			const data = await request.formData();
			const email = normalizeEmail(field(data, 'email'));
			const form = readMemberForm(data);
			if ('problem' in form) return form.problem;
			const [members, rights] = await Promise.all([readTab('members'), readTab('rights')]);
			const row = members.rows.find((r) => normalizeEmail(r.values.email) === email);
			if (!row) return t.admin.memberGone;
			const groups = formatRoles(rolesFromForm(data));
			const edited = { ...row.values, groups, status: form.values.status };
			if (locksOutManagers({ members: valuesOf(members), rights: valuesOf(rights) }, { members: [...valuesOf(members, [row.row]), edited] })) {
				return t.admin.lastManager;
			}
			// A parent's children, by name or email; kept as emails, which don't change with a name.
			const children = splitGroups(field(data, 'children'));
			const found = children.map((child) =>
				members.rows.find((other) => (child.includes('@') ? normalizeEmail(other.values.email) === normalizeEmail(child) : normalize(other.values.name) === normalize(child)))
			);
			const unknown = children.filter((_, i) => !found[i]);
			if (unknown.length) return t.admin.childrenUnknown(unknown.join(', '));
			const childEmails = [...new Set(found.map((other) => normalizeEmail(other!.values.email)).filter((child) => child !== email))];
			const aliases = checkAliases(field(data, 'aliases'), email, members);
			if (typeof aliases === 'string') return aliases;
			// Another address signs in as this member: an app (locals.app, docs/wiki/API.md) may
			// keep or drop them, never add one, or it would have a way in of its own.
			const known = new Set(parseEmailList(row.values.aliases));
			if (locals.app && aliases.some((alias) => !known.has(alias))) return t.admin.aliasNotForApps;
			const needed = [...(childEmails.length ? ['children' as const] : []), ...(aliases.length ? ['aliases' as const] : [])].filter((key) => members.missing.includes(key));
			const table = needed.length ? await ensureColumns('members', needed) : members;
			// Roles as ticked; the form lists every group the member has, so none is lost.
			await updateRecord(
				'members',
				table,
				row.row,
				writable(table, { ...form.values, groups, children: childEmails.join(', '), aliases: aliases.join(', ') })
			);
		}),

	removeMember: ({ request, locals }) =>
		change(locals, async () => {
			const email = normalizeEmail(field(await request.formData(), 'email'));
			const [members, rights] = await Promise.all([readTab('members'), readTab('rights')]);
			const rows = members.rows.filter((row) => normalizeEmail(row.values.email) === email);
			const before = { members: valuesOf(members), rights: valuesOf(rights) };
			if (locksOutManagers(before, { members: valuesOf(members, rows.map((row) => row.row)) })) return t.admin.lastManager;
			await deleteRows('members', members, rows.map((row) => row.row));
			// Rights given to their addresses go with them, or they'd be back if the address is added again (#464).
			const addresses = memberAddresses(rows.map((row) => row.values));
			const grants = rights.rows.filter((row) => addresses.has(normalizeEmail(row.values.who ?? ''))).map((row) => row.row);
			if (grants.length) await deleteRows('rights', rights, grants);
		}),

	/** What "Alle Daten löschen" would delete (#158), shown before anything happens. */
	erasePreview: async ({ request, locals }) => {
		requireRight(locals, 'mitglieder.verwalten');
		const email = normalizeEmail(field(await request.formData(), 'email'));
		try {
			return { erase: await previewErase(email) };
		} catch (error) {
			if (error instanceof EraseAddressError) return fail(400, { message: t.admin.memberGone });
			console.error('Previewing a deletion failed:', error);
			return fail(503, { message: t.messages.sheetFailed });
		}
	},

	/** Deletes a member and everything the app keeps about them, after the preview (#158). */
	erase: async ({ request, locals }) => {
		requireRight(locals, 'mitglieder.verwalten');
		const email = normalizeEmail(field(await request.formData(), 'email'));
		try {
			const done = await eraseMember(email);
			await refreshAfterWrite();
			return { saved: true, erased: done.name || done.email };
		} catch (error) {
			if (error instanceof EraseAddressError) return fail(400, { message: t.admin.memberGone });
			console.error('Deleting a member failed:', error);
			return fail(503, { message: t.erase.failed });
		}
	},

	grant: ({ request, locals }) =>
		change(locals, async () => {
			const data = await request.formData();
			const who = field(data, 'who');
			const right = field(data, 'right') as Right;
			if (!who || !RIGHTS.includes(right)) return t.messages.grantMissing;
			if (who.includes('@') && !EMAIL.test(who)) return t.admin.invalidEmail;
			const rights = await readTab('rights');
			if (rights.rows.some((row) => whoKey(row.values.who) === whoKey(who) && row.values.right.trim().toLowerCase() === right)) {
				return t.admin.grantExists;
			}
			await appendRecords('rights', rights, [{ who: who.includes('@') ? normalizeEmail(who) : who, right }]);
		}),

	addGroup: ({ request, locals }) =>
		change(locals, async () => {
			const data = await request.formData();
			const part = field(data, 'part');
			const players = splitNames(String(data.get('players') ?? '').slice(0, 500));
			if (!part || !players.length) return t.admin.groupMissing;
			const table = await readTab('instrumentGroups');
			// The first own row replaces the presets, so they're copied in first and stay in effect.
			const defaults = table.rows.length
				? []
				: Object.entries(config.sharedParts ?? {}).map(([name, list]) => ({ part: name, players: list.join(', ') }));
			await appendRecords('instrumentGroups', table, [
				...defaults,
				{ part, players: players.join(', '), mutual: data.get('mutual') === 'on' ? 'TRUE' : 'FALSE', note: field(data, 'note') }
			]);
		}),

	removeGroup: ({ request, locals }) =>
		change(locals, async () => {
			const data = await request.formData();
			const row = Number(data.get('row'));
			const table = await readTab('instrumentGroups');
			// The row number plus the part name, so a row that moved in the meantime isn't deleted by mistake.
			const target = table.rows.find((r) => r.row === row && normalize(r.values.part) === normalize(field(data, 'part')));
			if (!target) return t.admin.groupGone;
			await deleteRows('instrumentGroups', table, [target.row]);
		}),

	/**
	 * Personal access links: "show" the current one again, "new" (ends the old one and its
	 * sessions) or "revoke". The link is only ever shown to the admin, who sends it themselves.
	 */
	link: async ({ request, locals, url }) => {
		requireRight(locals, 'mitglieder.verwalten');
		const auth = authConfig();
		if (auth.mode !== 'on' || !auth.sessionSecret) return fail(400, { message: t.admin.linkUnavailable });
		const data = await request.formData();
		const email = normalizeEmail(field(data, 'email'));
		const mode = field(data, 'mode');
		let version = 0;
		const result = await change(locals, async () => {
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
		return { ...result, link: { email, url: `${url.origin}/auth/link/${await linkToken(email, version, auth.sessionSecret)}` } };
	},

	/** A link for someone new, who fills in their own details; shown right away to copy and send. */
	invite: async ({ request, locals, url }) => {
		requireRight(locals, 'mitglieder.verwalten');
		if (authConfig().mode !== 'on') return fail(400, { message: t.admin.linkUnavailable });
		const data = await request.formData();
		const groups = [...new Set(data.getAll('group').map((value) => String(value).trim().slice(0, 100)).filter(Boolean))];
		try {
			const invite = await createInvite({ label: field(data, 'label'), groups: groups.join(', '), by: locals.access.user?.email ?? '' });
			return { invited: { id: invite.id, url: inviteUrl(url.origin, invite.id) } };
		} catch (error) {
			console.error('Making an invitation failed:', error);
			return fail(503, { message: t.invite.failed });
		}
	},

	/** Takes an invitation back before it's used. */
	inviteRevoke: async ({ request, locals }) => {
		requireRight(locals, 'mitglieder.verwalten');
		try {
			await removeInvite(field(await request.formData(), 'id'));
			return { inviteRevoked: true };
		} catch (error) {
			console.error('Revoking an invitation failed:', error);
			return fail(503, { message: t.invite.failed });
		}
	},

	/** A role's description and rights; a new name adds the role to "Gruppen". */
	/** Opens drills of the Übebereich for a member (#327), or closes those opened before; none clears them. */
	drillUnlocks: async ({ request, locals }) => {
		requireRight(locals, 'mitglieder.verwalten');
		const data = await request.formData();
		const email = normalizeEmail(field(data, 'email'));
		const list = await getAccessList();
		if (!list?.membersByEmail.has(email)) return fail(400, { message: t.admin.drillUnlockNoMember });
		const known = new Set<string>(STAGES.flat());
		const cards = data.getAll('card').map(String).filter((card) => known.has(card));
		await getStore().setDrillUnlocks(email, cards, normalizeEmail(locals.access.user?.email ?? ''));
		return { saved: true, message: cards.length ? t.admin.drillUnlockSaved(cards.length) : t.admin.drillUnlockCleared };
	},

	setRole: ({ request, locals }) =>
		change(locals, async () => {
			const data = await request.formData();
			const name = field(data, 'name');
			if (!name || name.includes('@')) return t.admin.roleNameMissing;
			// "Gruppen" uses these to give orchestras and separate roles: a role named with them could never be held (#466).
			if (/[(),;]/.test(name)) return t.admin.roleNameSigns;
			const wanted = RIGHTS.filter((right) => right !== 'ansehen' && data.getAll('right').includes(right));
			const [groups, rights, members] = await Promise.all([readTab('groups'), readTab('rights'), readTab('members')]);
			const group = groups.rows.find((row) => normalize(row.values.name) === normalize(name));
			const description = field(data, 'description');
			const plan = planRoleRights(
				rights.rows.map((row) => ({ row: row.row, who: row.values.who, right: row.values.right })),
				group?.values.name ?? name,
				wanted
			);
			const after = [...valuesOf(rights, plan.remove), ...plan.add.map((right) => ({ who: group?.values.name ?? name, right }))];
			if (locksOutManagers({ members: valuesOf(members), rights: valuesOf(rights) }, { rights: after })) return t.admin.lastManager;
			if (!group) await appendRecords('groups', groups, [{ name, description }]);
			else if (data.has('description') && group.values.description !== description) {
				await updateRecord('groups', groups, group.row, { description });
			}
			if (plan.add.length) await appendRecords('rights', rights, plan.add.map((right) => ({ who: group?.values.name ?? name, right })));
			await deleteRows('rights', rights, plan.remove);
		}),

	/** Removes a role and its rights. Members keep the name in "Gruppen" until edited; it grants nothing. */
	removeRole: ({ request, locals }) =>
		change(locals, async () => {
			const name = field(await request.formData(), 'name');
			const [groups, rights, members] = await Promise.all([readTab('groups'), readTab('rights'), readTab('members')]);
			const plan = planRoleRights(
				rights.rows.map((row) => ({ row: row.row, who: row.values.who, right: row.values.right })),
				name,
				[]
			);
			if (locksOutManagers({ members: valuesOf(members), rights: valuesOf(rights) }, { rights: valuesOf(rights, plan.remove) })) return t.admin.lastManager;
			await deleteRows('rights', rights, plan.remove);
			await deleteRows('groups', groups, groups.rows.filter((row) => normalize(row.values.name) === normalize(name)).map((row) => row.row));
		}),

	/** Adds the preset roles that are missing, with their rights. */
	addRoles: ({ locals }) =>
		change(locals, async () => {
			const [groups, rights] = await Promise.all([readTab('groups'), readTab('rights')]);
			const roles = missingRoles(config.roles ?? [], groups.rows.map((row) => ({ name: row.values.name })));
			if (!roles.length) return;
			await appendRecords('groups', groups, roles.map(({ name, description }) => ({ name, description })));
			await appendRecords('rights', rights, roles.flatMap(({ name, rights: list }) => list.map((right) => ({ who: name, right }))));
		}),

	revoke: ({ request, locals }) =>
		change(locals, async () => {
			const data = await request.formData();
			const who = whoKey(field(data, 'who'));
			const right = field(data, 'right').toLowerCase();
			const [rights, members] = await Promise.all([readTab('rights'), readTab('members')]);
			const gone = rights.rows.filter((row) => whoKey(row.values.who) === who && row.values.right.trim().toLowerCase() === right).map((row) => row.row);
			if (locksOutManagers({ members: valuesOf(members), rights: valuesOf(rights) }, { rights: valuesOf(rights, gone) })) return t.admin.lastManager;
			await deleteRows('rights', rights, gone);
		})
};
