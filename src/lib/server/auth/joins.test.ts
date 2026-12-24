import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { memoryStore } from '#lib/server/db/memory.ts';
import { formData } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** A group link: anyone may use it, so nobody gets in, and no password works, before an admin approves them. */

const sheet = fakeSheet();
const store = memoryStore();
const mails: { to: string; text: string }[] = [];
let background: Promise<unknown> = Promise.resolve();
let mail = true;

// One after another, as the real lock does.
let tail: Promise<unknown> = Promise.resolve();
let locked = false;
const withSheetLock = <T>(run: () => Promise<T>): Promise<T> => {
	const turn = tail.then(async () => {
		locked = true;
		try {
			return await run();
		} finally {
			locked = false;
		}
	});
	tail = turn.catch(() => undefined);
	return turn;
};

vi.mock('#lib/server/sheet-writes.ts', () => ({ ...sheet.module, withSheetLock }));
vi.mock('#lib/server/db/index.ts', () => ({ getStore: () => store }));
vi.mock('#lib/server/auth/index.ts', () => ({ authConfig: () => ({ mode: 'on', sessionSecret: 'x'.repeat(32), bootstrapAdmins: ['boss@example.org'] }) }));
vi.mock('#lib/server/env.ts', async (actual) => ({ ...(await actual<object>()), orchestra: () => ({ name: 'Testorchester' }), runInBackground: (work: Promise<unknown>) => (background = work) }));
vi.mock('#lib/server/mail/index.ts', () => ({ mailReady: async () => mail, sendMail: async (to: string, _subject: string, text: string) => mails.push({ to, text }) }));

const { askToJoin, dropJoinPassword, joinDetails, MAX_WAITING } = await import('./joins.ts');
const { createInvite, findInvite, GROUP_INVITE_DAYS, INVITE_DAYS } = await import('./invites.ts');
const { verifyPassword } = await import('./password.ts');
const { approveRequests, declineRequests } = await import('../admin/members.ts');

const PASSWORD = 'ein langes Passwort 42';
const group = () => createInvite({ label: '', groups: '', by: 'admin@example.org', group: true, orchestra: 'A' });
const ask = (id: string, email: string, password = PASSWORD, ip = '1.1.1.1') =>
	askToJoin(id, { email, password, values: { name: `Person ${email}`, instrument: 'Bratsche', orchestras: 'A', status: 'aktiv' } }, ip);
const decide = (email: string | string[]) => new Request('http://app/admin', { method: 'POST', body: formData({ email }) });
const waiting = () => sheet.tabs.requests!.map((row) => row.email);
const memberRow = (email: string) => sheet.tabs.members!.find((row) => row.email === email);

beforeEach(async () => {
	Object.assign(sheet.tabs, { members: [{ email: 'mia@example.org', name: 'Mia Beispiel', aliases: 'mia.privat@example.org', status: 'aktiv' }], requests: [] });
	await store.setState('invites', '[]');
	await store.setState('joins', '[]');
	for (const email of ['anna@example.org', 'ben@example.org', 'konto@example.org']) await store.deleteAccount(email);
	await store.pruneHits(0);
	mails.length = 0;
	mail = true;
	expect(locked).toBe(false);
});

describe('a group link', () => {
	it('lasts longer than one for a single person, and never gives a role', async () => {
		const now = Date.parse('2026-12-24T10:00:00Z');
		const invite = await createInvite({ label: '', groups: 'Admin', by: '', group: true, orchestra: 'B' }, now);
		expect(invite).toMatchObject({ groups: '', group: true, orchestra: 'B' });
		expect(await findInvite(invite.id, now + (INVITE_DAYS + 1) * 86_400_000)).not.toBeNull();
		expect(await findInvite(invite.id, now + GROUP_INVITE_DAYS * 86_400_000 + 1)).toBeNull();
	});

	it('works for many at once, and keeps everyone’s details', async () => {
		const { id } = await group();
		const people = Array.from({ length: 8 }, (_, n) => `person${n}@example.org`);
		const answers = await Promise.all(people.map((email) => ask(id, email)));
		expect(answers.every((answer) => answer.state === 'asked')).toBe(true);
		expect(waiting().sort()).toEqual(people);
		expect((await joinDetails()).size).toBe(8);
		expect(await findInvite(id)).not.toBeNull();
	});

	it('lets nobody in before they are approved', async () => {
		const { id } = await group();
		expect(await ask(id, 'Anna@Example.org')).toEqual({ state: 'asked', mail: true });
		expect(memberRow('anna@example.org')).toBeUndefined();
		expect(await store.accountOf('anna@example.org')).toBeFalsy();
		// The admin's list shows what they play, never the hash.
		expect((await joinDetails()).get('anna@example.org')).toEqual({ instrument: 'Bratsche', orchestras: 'A', unchecked: true });
	});

	it('makes no request for a member, an admin or an existing account', async () => {
		const { id } = await group();
		await store.saveAccount({ email: 'konto@example.org', passwordHash: 'h', stamp: 's' });
		for (const email of ['mia@example.org', 'mia.privat@example.org', 'boss@example.org', 'konto@example.org']) {
			expect(await ask(id, email)).toEqual({ state: 'exists' });
		}
		expect(waiting()).toEqual([]);
	});

	it('is refused when it is withdrawn, or is a link for one person', async () => {
		const single = await createInvite({ label: '', groups: '', by: '' });
		expect(await ask(single.id, 'anna@example.org')).toEqual({ state: 'invalid' });
		expect(await ask('weg', 'anna@example.org')).toEqual({ state: 'invalid' });
	});

	it('puts no password on a request someone else made', async () => {
		const { id } = await group();
		sheet.tabs.requests!.push({ email: 'anna@example.org', name: 'Anna Echt' });
		expect(await ask(id, 'anna@example.org')).toMatchObject({ state: 'asked' });
		expect(waiting()).toEqual(['anna@example.org']);
		await approveRequests(decide('anna@example.org'), 'http://app');
		expect(await store.accountOf('anna@example.org')).toBeFalsy();
	});

	it('stops when more wait than any orchestra has', async () => {
		const { id } = await group();
		sheet.tabs.requests = Array.from({ length: MAX_WAITING }, (_, n) => ({ email: `p${n}@example.org`, name: 'P' }));
		expect(await ask(id, 'anna@example.org')).toEqual({ state: 'limited' });
	});
});

describe('deciding on them', () => {
	it('approves with instruments, orchestra and password, and tells them', async () => {
		const { id } = await group();
		await ask(id, 'anna@example.org');
		await ask(id, 'ben@example.org');
		expect(await approveRequests(decide('anna@example.org'), 'http://app')).toEqual({ saved: true });
		await background;
		expect(memberRow('anna@example.org')).toMatchObject({ name: 'Person anna@example.org', instrument: 'Bratsche', orchestras: 'A', status: 'aktiv' });
		expect(memberRow('anna@example.org')!.groups ?? '').toBe('');
		expect(await verifyPassword(PASSWORD, (await store.accountOf('anna@example.org'))?.passwordHash)).toBe(true);
		expect(mails).toHaveLength(1);
		expect(mails[0]).toMatchObject({ to: 'anna@example.org', text: t.invite.approvedBody('Person', 'Testorchester', 'http://app/anmelden') });
		// Ben still waits, with his details.
		expect(waiting()).toEqual(['ben@example.org']);
		expect([...(await joinDetails()).keys()]).toEqual(['ben@example.org']);
	});

	it('forgets everything about someone declined', async () => {
		const { id } = await group();
		await ask(id, 'anna@example.org');
		expect(await declineRequests(decide('anna@example.org'))).toEqual({ saved: true });
		expect(waiting()).toEqual([]);
		expect((await joinDetails()).size).toBe(0);
		expect(await store.accountOf('anna@example.org')).toBeFalsy();
	});

	it('drops the password when the address’s owner asks themselves', async () => {
		const { id } = await group();
		await ask(id, 'anna@example.org');
		expect(await dropJoinPassword('anna@example.org')).toBe(true);
		expect(await dropJoinPassword('anna@example.org')).toBe(false);
		await approveRequests(decide('anna@example.org'), 'http://app');
		expect(memberRow('anna@example.org')).toMatchObject({ instrument: 'Bratsche' });
		expect(await store.accountOf('anna@example.org')).toBeFalsy();
	});

	it('gives no way in to an address added by hand meanwhile', async () => {
		const { id } = await group();
		await ask(id, 'anna@example.org');
		sheet.tabs.members!.push({ email: 'anna@example.org', name: 'Anna Echt' });
		await approveRequests(decide('anna@example.org'), 'http://app');
		await background;
		expect(await store.accountOf('anna@example.org')).toBeFalsy();
		expect(mails).toEqual([]);
	});
});
