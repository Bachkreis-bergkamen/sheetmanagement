import { currentStatus, formatRoles, locksOutManagers, normalizeEmail, splitGroups, type MemberStatus } from '#lib/access/access.ts';
import { canSwitch, rolesLeft, switchCells, UNDO_DAYS, undoable, type OrchestraSwitch, type SwitchCells, type SwitchedMember } from '#lib/access/orchestra-switch.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { daysBefore } from '#lib/page-counts.ts';
import { readState, writeState } from '#lib/server/app-state.ts';
import { today, writable } from '#lib/server/members.ts';
import { getAccessList } from '#lib/server/repertoire.ts';
import { readTab, updateRecords, withSheetLock } from '#lib/server/sheet-writes.ts';
import { change, field, valuesOf } from './change.ts';

/** /admin/orchesterwechsel (#618): the page's data, the switch, and undoing the last one. */

const KEY = 'orchestra-switch';

/** The last switch, while it can be undone. */
const lastSwitch = () =>
	readState(KEY, (value) => {
		const done = value as OrchestraSwitch | null | undefined;
		return done?.at && Array.isArray(done.members) && done.members.length && done.at.slice(0, 10) >= daysBefore(today(), UNDO_DAYS) ? done : null;
	});

export async function switchPage() {
	const [access, last] = await Promise.all([
		getAccessList(),
		lastSwitch().catch((cause) => {
			console.error('Reading the last switch of orchestras failed:', cause);
			return null;
		})
	]);
	const day = today();
	return {
		ready: !!access?.tables.members && !!access.tables.rights,
		orchestras: config.orchestras,
		members: (access?.members ?? [])
			.filter((member) => config.orchestras.some((orchestra) => canSwitch(member, orchestra)))
			.map((member) => ({
				email: member.email,
				name: member.name,
				instrument: member.instrument,
				orchestras: member.orchestras,
				status: currentStatus(member, day),
				// Per orchestra, the roles that stay with it.
				roles: Object.fromEntries(member.orchestras.map((orchestra) => [orchestra, formatRoles(rolesLeft(member.roles, orchestra))]))
			}))
			.sort((a, b) => a.name.localeCompare(b.name, config.locale)),
		last: last && { at: last.at, from: last.from, to: last.to, count: last.members.length }
	};
}

const cellsOf = (values: Partial<Record<string, string>>): SwitchCells => ({ orchestras: values.orchestras ?? '', status: values.status ?? '', pausedUntil: values.pausedUntil ?? '' });

/** Writes the cells of these members, unless nobody could manage members afterwards. */
async function save(pick: (cells: (email: string) => SwitchCells | undefined) => SwitchedMember[] | string): Promise<SwitchedMember[] | string> {
	const [table, rights] = await Promise.all([readTab('members'), readTab('rights')]);
	const rows = new Map(table.rows.map((row) => [normalizeEmail(row.values.email), row]));
	const members = pick((email) => {
		const row = rows.get(email);
		return row && cellsOf(row.values);
	});
	if (typeof members === 'string') return members;
	const after = new Map(members.map((member) => [member.email, member.after]));
	const edited = table.rows.map((row) => ({ ...row.values, ...after.get(normalizeEmail(row.values.email)) }));
	if (locksOutManagers({ members: valuesOf(table), rights: valuesOf(rights) }, { members: edited })) return t.admin.lastManager;
	await updateRecords('members', table, members.map((member) => ({ row: rows.get(member.email)!.row, values: writable(table, { ...member.after }) })));
	return members;
}

export const switchOrchestra = (request: Request) =>
	change(async () => {
		const data = await request.formData();
		const from = field(data, 'von');
		const target = field(data, 'nach');
		const to = target === 'inaktiv' ? null : target;
		const wanted = new Set(data.getAll('mitglied').map((email) => normalizeEmail(String(email).slice(0, 200))));
		if (!config.orchestras.includes(from) || (to !== null && !config.orchestras.includes(to)) || from === to) return t.orchestraSwitch.choose;
		if (!wanted.size) return t.orchestraSwitch.nobody;
		return withSheetLock(async () => {
			const members = await save((cells) => {
				const found = [...wanted].flatMap((email) => {
					const before = cells(email);
					if (!before || !canSwitch({ orchestras: splitGroups(before.orchestras), status: before.status as MemberStatus }, from)) return [];
					return [{ email, before, after: switchCells(before, from, to, config.orchestras) }];
				});
				// All or none: the preview showed every one of them.
				return found.length === wanted.size ? found : t.orchestraSwitch.changed;
			});
			if (typeof members === 'string') return members;
			await writeState(KEY, { at: new Date().toISOString(), from, to, members } satisfies OrchestraSwitch);
		});
	});

/** Undoes the last switch, once. Who was edited since stays as they are; the answer says how many. */
export async function undoSwitch() {
	let left = 0;
	const answer = await change(() =>
		withSheetLock(async () => {
			const last = await lastSwitch();
			if (!last) return t.orchestraSwitch.noUndo;
			const members = await save((cells) => undoable(last, cells).map(({ email, before, after }) => ({ email, before: after, after: before })));
			if (typeof members === 'string') return members;
			left = last.members.length - members.length;
			await writeState(KEY, null);
		})
	);
	return 'saved' in answer ? { undone: true, left } : answer;
}

/** Takes an erased member out of what is kept for the undo. */
export async function forgetInSwitch(email: string): Promise<void> {
	const last = await lastSwitch();
	if (last?.members.some((member) => member.email === email)) await writeState(KEY, { ...last, members: last.members.filter((member) => member.email !== email) });
}
