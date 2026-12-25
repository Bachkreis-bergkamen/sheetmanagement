import { readState, writeState } from '../app-state.ts';
import { randomToken } from './session.ts';

/**
 * Invitation links: an admin makes one in /admin and sends it themselves; whoever opens it
 * picks their own name, email, password and instruments and is a member from then on. Each
 * link works once and for INVITE_DAYS. Kept in the store's state (one small list), not in
 * the sheet, so nobody with the sheet open sees a link that still works.
 *
 * A group link is for a whole orchestra (as a link or a QR code on a poster): it works for
 * everyone and for GROUP_INVITE_DAYS, gives no roles, and an admin approves each person
 * (joins.ts), since it can reach anyone.
 */

export const INVITE_DAYS = 14;
export const GROUP_INVITE_DAYS = 60;
const KEY = 'invites';

export interface Invite {
	/** The random part of the link; also its id. */
	id: string;
	/** Who it's meant for, so the admin recognises it in the list ("Anna, Bratsche"). */
	label: string;
	/** Roles the new member gets, comma-separated as in "Mitglieder". */
	groups: string;
	/** Admin who made it. */
	by: string;
	/** ISO times. */
	createdAt: string;
	expiresAt: string;
	/** A group link: many people may use it, each waiting for approval. */
	group?: boolean;
	/** What the form starts with, for someone who gave these details already (#621); they can change them. */
	person?: { name: string; email: string; instrument: string };
	/** The orchestra the link is for, ticked in the form; empty: none in particular. */
	orchestra?: string;
	/** The address someone started joining with: if that failed halfway, they can finish it (#463). */
	joining?: string;
}

const isInvite = (value: unknown): value is Invite =>
	!!value && typeof value === 'object' && typeof (value as Invite).id === 'string' && typeof (value as Invite).expiresAt === 'string';

const read = () => readState(KEY, (value) => (Array.isArray(value) ? value.filter(isInvite) : []));

const write = (invites: Invite[]) => writeState(KEY, invites);

const open = (invite: Invite, now: number) => Date.parse(invite.expiresAt) > now;

/** The links that still work, newest first; expired ones are dropped here. */
export async function openInvites(now = Date.now()): Promise<Invite[]> {
	return (await read()).filter((invite) => open(invite, now)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createInvite(input: Pick<Invite, 'label' | 'groups' | 'by' | 'group' | 'orchestra' | 'person'>, now = Date.now()): Promise<Invite> {
	const invite: Invite = {
		id: randomToken(18),
		label: input.label,
		// Never a role for whoever happens to have a group link.
		groups: input.group ? '' : input.groups,
		by: input.by,
		createdAt: new Date(now).toISOString(),
		expiresAt: new Date(now + (input.group ? GROUP_INVITE_DAYS : INVITE_DAYS) * 86_400_000).toISOString(),
		...(input.group ? { group: true, orchestra: input.orchestra ?? '' } : input.person ? { person: input.person, orchestra: input.orchestra ?? '' } : {})
	};
	await write([...(await read()).filter((other) => open(other, now)), invite]);
	return invite;
}

/** The link's invitation while it still works, else null. */
export async function findInvite(id: string, now = Date.now()): Promise<Invite | null> {
	if (!id || id.length > 64) return null;
	return (await read()).find((invite) => invite.id === id && open(invite, now)) ?? null;
}

/** Notes who is joining with a link, before their row is written (#463). */
export async function markJoining(id: string, email: string, now = Date.now()): Promise<void> {
	await write((await read()).filter((invite) => open(invite, now)).map((invite) => (invite.id === id ? { ...invite, joining: email } : invite)));
}

/** Takes an erased admin's address off the links they made (#465); the links keep working. */
export async function forgetInviter(email: string, now = Date.now()): Promise<void> {
	const invites = await read();
	if (invites.some((invite) => invite.by === email)) {
		await write(invites.filter((invite) => open(invite, now)).map((invite) => (invite.by === email ? { ...invite, by: '' } : invite)));
	}
}

/** Deletes the links that no longer work; from the daily retention job. */
export async function dropExpired(now = Date.now()): Promise<void> {
	const invites = await read();
	const left = invites.filter((invite) => open(invite, now));
	if (left.length < invites.length) await write(left);
}

/** Ends a link: after it was used, or when the admin takes it back. */
export async function removeInvite(id: string, now = Date.now()): Promise<void> {
	await write((await read()).filter((invite) => invite.id !== id && open(invite, now)));
}

export const inviteUrl = (origin: string, id: string) => `${origin}/auth/einladung/${id}`;
