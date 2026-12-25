import { currentStatus, missingRoles, resolveAccess, RIGHTS, roleRights } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { commonInstruments, parseInstruments, playableInstruments } from '#lib/music/my-parts.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { authConfig } from '#lib/server/auth/index.ts';
import { GROUP_INVITE_DAYS, INVITE_DAYS, inviteUrl, openInvites } from '#lib/server/auth/invites.ts';
import { joinDetails } from '#lib/server/auth/joins.ts';
import { getStore } from '#lib/server/db/index.ts';
import { isOn } from '#lib/server/env.ts';
import { today } from '#lib/server/members.ts';
import { newcomersPage } from '#lib/server/newcomers.ts';
import { getAccessList, getInstrumentGroups } from '#lib/server/repertoire.ts';
import { qrPath } from '#lib/tickets/qr.ts';

/** Everything /admin shows: requests, members with their rights, roles, invitations and instrument groups. */
export async function adminOverview(locals: App.Locals, origin: string) {
	if (locals.auth === 'off') return { state: 'off' as const };

	const [list, groups, joins, newcomers] = await Promise.all([getAccessList(), getInstrumentGroups(), joinDetails().catch(() => new Map()), newcomersPage().catch(() => null)]);
	const day = today();
	const auth = authConfig();
	const ready = !!(list?.tables.members && list.tables.rights && list.tables.requests);
	return {
		// Drills opened for members by hand (#327), when the Übebereich is on.
		drillUnlocks: isOn('drills') ? Object.fromEntries(await getStore().drillUnlocksAll().catch(() => new Map<string, string[]>())) : null,
		invites: await invites(auth, origin, !!locals.app),
		// Who asked to play along on the website (#621), answered or not.
		newcomers: newcomers?.people.length ?? 0,
		inviteDays: INVITE_DAYS,
		groupInviteDays: GROUP_INVITE_DAYS,
		state: ready ? ('ready' as const) : ('not-set-up' as const),
		bootstrapAdmins: auth.mode === 'on' ? auth.bootstrapAdmins : [],
		requests: list?.requests.map(({ email, name, requestedAt }) => ({ email, name, requestedAt, join: joins.get(email) ?? null })) ?? [],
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
}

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
		return (await openInvites()).map(({ id, label, groups, expiresAt, group = false, orchestra = '' }, index) => {
			const shown = { label, groups, expiresAt, group, orchestra };
			if (forApp) return { ...shown, id: `withheld-${index + 1}`, url: '', qr: null };
			const url = inviteUrl(origin, id);
			return { ...shown, id, url, qr: group ? qrPath(url) : null };
		});
	} catch {
		return null;
	}
}
