import { memberAddresses, normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { readState, writeState } from '../app-state.ts';
import { getStore } from '../db/index.ts';
import { orchestra } from '../env.ts';
import { mailReady, sendMail } from '../mail/index.ts';
import type { MemberValues } from '../members.ts';
import { appendRecords, readTab, refreshAfterWrite, withSheetLock } from '../sheet-writes.ts';
import { authConfig } from './index.ts';
import { findInvite } from './invites.ts';
import { hashPassword, newStamp } from './password.ts';

/**
 * Joining with a group link (invites.ts): each person fills in their details and a password,
 * and waits as an access request until an admin approves them on /admin.
 *
 * Nobody has checked that the address is theirs. So the password stays here, as a hash, and
 * becomes an account only when their request is approved; until then it opens nothing. If the
 * address turns out to belong to someone else (they sign in and ask on /zugang), it is dropped.
 * Changes run in the sheet's turn (withSheetLock), as many may join at the same rehearsal.
 */

const KEY = 'joins';
// A whole orchestra on one WLAN shares one address; a script should still run into a limit.
const PER_IP = 200;
const WINDOW_MINUTES = 60;
/** More people waiting than any orchestra has: the link got around. */
export const MAX_WAITING = 300;

export interface Join {
	email: string;
	/** Name, instruments and orchestras as for "Mitglieder". */
	values: MemberValues;
	/** Null once dropped: they sign in another way. */
	passwordHash: string | null;
}

const isJoin = (value: unknown): value is Join =>
	!!value && typeof value === 'object' && typeof (value as Join).email === 'string' && !!(value as Join).values && typeof (value as Join).values === 'object';

const read = () => readState(KEY, (value) => (Array.isArray(value) ? value.filter(isJoin) : []));

/** What these people entered with a group link, by email; those who asked another way are missing. */
export async function joinsOf(emails: string[]): Promise<Map<string, Join>> {
	const wanted = new Set(emails.map(normalizeEmail));
	return new Map((await read()).filter((join) => wanted.has(join.email)).map((join) => [join.email, join]));
}

/** For the list of requests: what each entered, without the password's hash. */
export async function joinDetails(): Promise<Map<string, { instrument: string; orchestras: string; unchecked: boolean }>> {
	return new Map(
		(await read()).map(({ email, values, passwordHash }) => [email, { instrument: values.instrument ?? '', orchestras: values.orchestras ?? '', unchecked: !!passwordHash }])
	);
}

export type Asked = { state: 'asked'; mail: boolean } | { state: 'invalid' } | { state: 'exists' } | { state: 'limited' };

export async function askToJoin(inviteId: string, input: { email: string; values: MemberValues; password: string }, ip: string): Promise<Asked> {
	const store = getStore();
	const email = normalizeEmail(input.email);
	if ((await store.hit(`join-ip:${ip}`, WINDOW_MINUTES)) > PER_IP) return { state: 'limited' };
	const passwordHash = await hashPassword(input.password);
	const state = await withSheetLock(async () => {
		if (!(await findInvite(inviteId))?.group) return 'invalid' as const;
		const [members, requests, account, joins] = await Promise.all([readTab('members'), readTab('requests'), store.accountOf(email), read()]);
		const auth = authConfig();
		const admins = auth.mode === 'on' ? auth.bootstrapAdmins : [];
		if (account || admins.includes(email) || memberAddresses(members.rows.map((row) => row.values)).has(email)) return 'exists' as const;
		const waiting = new Set(requests.rows.map((row) => normalizeEmail(row.values.email)));
		// Asked already: the first request stands, so nobody can put their password on another's.
		if (waiting.has(email)) return 'asked' as const;
		if (waiting.size >= MAX_WAITING) return 'limited' as const;
		// Details first: a request without them would be approved without instrument or password.
		await writeState(KEY, [...joins.filter((join) => waiting.has(join.email)), { email, values: input.values, passwordHash } satisfies Join]);
		await appendRecords('requests', requests, [{ email, name: input.values.name ?? '', requestedAt: new Date().toISOString().slice(0, 10) }]);
		return 'asked' as const;
	});
	if (state !== 'asked') return { state };
	await refreshAfterWrite();
	return { state, mail: await mailReady().catch(() => false) };
}

/** Approved: the passwords they chose work from now on. An account the address has by now stays. */
export async function openAccounts(joins: Map<string, Join>): Promise<void> {
	const store = getStore();
	await Promise.all(
		[...joins.values()].map(async ({ email, passwordHash }) => {
			if (passwordHash && !(await store.accountOf(email))) await store.saveAccount({ email, passwordHash, stamp: newStamp() });
		})
	);
}

/** Decided, or erased: what they entered goes. */
export async function dropJoins(emails: string[]): Promise<void> {
	const gone = new Set(emails.map(normalizeEmail));
	const joins = await read();
	if (joins.some((join) => gone.has(join.email))) await writeState(KEY, joins.filter((join) => !gone.has(join.email)));
}

/** The address's owner signed in and asks themselves: a password set with a group link may not be theirs. True if there was one. */
export async function dropJoinPassword(email: string): Promise<boolean> {
	const joins = await read();
	if (!joins.some((join) => join.email === email && join.passwordHash)) return false;
	await writeState(KEY, joins.map((join) => (join.email === email ? { ...join, passwordHash: null } : join)));
	return true;
}

/** Tells them by email that they're in, a few at a time; without connected mail nothing is sent. */
export async function announceApproval(joins: Join[], origin: string): Promise<void> {
	if (!(await mailReady())) return;
	const name = orchestra().name;
	const url = `${origin}/anmelden`;
	for (let i = 0; i < joins.length; i += 5) {
		await Promise.all(
			joins
				.slice(i, i + 5)
				.map(({ email, values }) => sendMail(email, t.invite.approvedSubject(name), t.invite.approvedBody((values.name ?? '').split(/\s+/)[0], name, url), { button: { label: t.email.toSignIn, url } }))
		);
	}
}
