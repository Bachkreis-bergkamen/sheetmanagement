import { splitGroups, type Member, type Role } from './access.ts';

/**
 * The change of orchestras at the start of a school year (#618): many members of one orchestra
 * move to another at once, or stop playing. Shown as a preview first, and kept for one undo.
 */

/** Where they go: an orchestra's short name, or null for "inaktiv". */
export type SwitchTarget = string | null;

/** The cells a switch writes, as they are in "Mitglieder". */
export interface SwitchCells {
	orchestras: string;
	status: string;
	pausedUntil: string;
}

export interface SwitchedMember {
	email: string;
	before: SwitchCells;
	after: SwitchCells;
}

export interface OrchestraSwitch {
	at: string;
	from: string;
	to: SwitchTarget;
	members: SwitchedMember[];
}

/** How long the last switch can be undone. */
export const UNDO_DAYS = 30;

/** Those who could move: they play in it now. Parents and those who stopped already don't. */
export const canSwitch = (member: Pick<Member, 'orchestras' | 'status'>, from: string): boolean =>
	member.orchestras.includes(from) && member.status !== 'inaktiv' && member.status !== 'eltern';

/** Their orchestras afterwards: the new one instead of the old, any other stays; in the configured order. */
export function orchestrasAfter(orchestras: readonly string[], from: string, to: SwitchTarget, order: readonly string[]): string[] {
	if (to === null) return [...orchestras];
	const place = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length);
	return [...new Set(orchestras.map((name) => (name === from ? to : name)))].sort((a, b) => place(a) - place(b));
}

export function switchCells(cells: SwitchCells, from: string, to: SwitchTarget, order: readonly string[]): SwitchCells {
	if (to === null) return { ...cells, status: 'inaktiv', pausedUntil: '' };
	return { ...cells, orchestras: orchestrasAfter(splitGroups(cells.orchestras), from, to, order).join(', ') };
}

/** Roles held for the old orchestra only: the switch leaves them, so the preview names them. */
export const rolesLeft = (roles: readonly Role[], from: string): Role[] => roles.filter((role) => role.orchestras.includes(from));

const same = (a: SwitchCells, b: SwitchCells) => a.orchestras === b.orchestras && a.status === b.status && a.pausedUntil === b.pausedUntil;

/** What an undo writes: only where the row is still as the switch left it, so a later edit stays. */
export function undoable(done: OrchestraSwitch, cellsOf: (email: string) => SwitchCells | undefined): SwitchedMember[] {
	return done.members.filter((member) => {
		const now = cellsOf(member.email);
		return !!now && same(now, member.after);
	});
}
