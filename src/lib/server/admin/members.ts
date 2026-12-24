import { formatRoles, locksOutManagers, memberAddresses, normalizeEmail, parseEmailList, parseRoles, planApproval, splitGroups, type Role } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { announceApproval, dropJoins, joinsOf, openAccounts } from '#lib/server/auth/joins.ts';
import { runInBackground } from '#lib/server/env.ts';
import { readMemberForm, writable } from '#lib/server/members.ts';
import { appendRecords, deleteRows, readTab, updateRecord, withSheetLock } from '#lib/server/sheet-writes.ts';
import { change, EMAIL, field, valuesOf } from './change.ts';

/** The members on /admin: letting people in, editing them, taking them off the list. */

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

async function approve(list: string[], origin: string) {
	const [members, requests] = await Promise.all([readTab('members'), readTab('requests')]);
	// Aliases count as taken too: a new row with a member's other address would take that sign-in (#461).
	const plan = planApproval(
		[...memberAddresses(members.rows.map((row) => row.values))],
		requests.rows.map((row) => ({ row: row.row, email: row.values.email, name: row.values.name })),
		list
	);
	if (!plan.remove.length) return t.admin.requestGone;
	// Who came with a group link brought instruments, orchestras and a password (auth/joins.ts).
	const joins = await joinsOf(plan.add.map(({ email }) => email));
	if (plan.add.length) {
		await appendRecords('members', members, plan.add.map((added) => ({ ...writable(members, joins.get(added.email)?.values ?? {}), ...added })));
	}
	await openAccounts(joins);
	await deleteRows('requests', requests, plan.remove);
	await dropJoins(list);
	if (joins.size) runInBackground(announceApproval([...joins.values()], origin));
}

async function decline(list: string[]) {
	const wanted = new Set(list);
	const requests = await readTab('requests');
	await deleteRows(
		'requests',
		requests,
		requests.rows.filter((row) => wanted.has(normalizeEmail(row.values.email))).map((row) => row.row)
	);
	await dropJoins(list);
}

// In the sheet's turn: someone joining with a group link meanwhile must not lose what they entered.
export const approveRequests = (request: Request, origin: string) =>
	change(async () => {
		const list = emails(await request.formData());
		return withSheetLock(() => approve(list, origin));
	});
export const declineRequests = (request: Request) =>
	change(async () => {
		const list = emails(await request.formData());
		return withSheetLock(() => decline(list));
	});

export const addMember = (request: Request) =>
	change(async () => {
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
	});

/** `forApp`: an app acts for the admin (docs/wiki/API.md). */
export const editMember = (request: Request, forApp: boolean) =>
	change(async () => {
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
		// Another address signs in as this member: an app may keep or drop them, never add one,
		// or it would have a way in of its own.
		const known = new Set(parseEmailList(row.values.aliases));
		if (forApp && aliases.some((alias) => !known.has(alias))) return t.admin.aliasNotForApps;
		// Roles as ticked; the form lists every group the member has, so none is lost.
		await updateRecord(
			'members',
			members,
			row.row,
			writable(members, { ...form.values, groups, children: childEmails.join(', '), aliases: aliases.join(', ') })
		);
	});

export const removeMember = (request: Request) =>
	change(async () => {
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
	});
