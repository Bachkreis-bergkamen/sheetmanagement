import { locksOutManagers, missingRoles, normalizeEmail, planRoleRights, RIGHTS, type Right } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { appendRecords, deleteRows, readTab, updateRecord } from '#lib/server/sheet-writes.ts';
import { change, EMAIL, field, valuesOf, whoKey } from './change.ts';

/** Roles and rights on /admin. Nothing here may leave the app without someone who can manage members (#468). */

export const grant = (request: Request) =>
	change(async () => {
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
	});

export const revoke = (request: Request) =>
	change(async () => {
		const data = await request.formData();
		const who = whoKey(field(data, 'who'));
		const right = field(data, 'right').toLowerCase();
		const [rights, members] = await Promise.all([readTab('rights'), readTab('members')]);
		const gone = rights.rows.filter((row) => whoKey(row.values.who) === who && row.values.right.trim().toLowerCase() === right).map((row) => row.row);
		if (locksOutManagers({ members: valuesOf(members), rights: valuesOf(rights) }, { rights: valuesOf(rights, gone) })) return t.admin.lastManager;
		await deleteRows('rights', rights, gone);
	});

/** A role's description and rights; a new name adds the role to "Gruppen". */
export const setRole = (request: Request) =>
	change(async () => {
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
	});

/** Removes a role and its rights. Members keep the name in "Gruppen" until edited; it grants nothing. */
export const removeRole = (request: Request) =>
	change(async () => {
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
	});

/** Adds the preset roles that are missing, with their rights. */
export const addRoles = () =>
	change(async () => {
		const [groups, rights] = await Promise.all([readTab('groups'), readTab('rights')]);
		const roles = missingRoles(config.roles ?? [], groups.rows.map((row) => ({ name: row.values.name })));
		if (!roles.length) return;
		await appendRecords('groups', groups, roles.map(({ name, description }) => ({ name, description })));
		await appendRecords('rights', rights, roles.flatMap(({ name, rights: list }) => list.map((right) => ({ who: name, right }))));
	});
