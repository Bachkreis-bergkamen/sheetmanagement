import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '#lib/server/db/memory.ts';

/**
 * Joining with an invitation (#460, #463): whoever has the link may not take over an address
 * that already signs in, and one link makes one member, however often it is submitted.
 */

const store = memoryStore();
vi.mock('#lib/server/db/index.ts', () => ({ getStore: () => store }));

type Values = Record<string, string>;
const tabs: Record<string, Values[]> = { members: [], requests: [] };
let appends = 0;
let failPassword = false;

const table = (key: string) => ({
	rows: tabs[key].map((values, i) => ({ row: i + 2, values: { ...values } })),
	missing: [],
	indexes: { email: 0, name: 1, instrument: 2, groups: 3, aliases: 4 },
	width: 5
});

let tail: Promise<unknown> = Promise.resolve();
vi.mock('#lib/server/sheet-writes.ts', () => ({
	SheetLayoutError: class extends Error {},
	readTab: async (key: string) => table(key),
	appendRecords: async (key: string, _table: unknown, rows: Values[]) => {
		appends++;
		// Lets a second request in, if nothing holds it back.
		await new Promise((resolve) => setTimeout(resolve, 5));
		tabs[key].push(...rows);
	},
	deleteRows: async (key: string, _table: unknown, rows: number[]) => {
		tabs[key] = tabs[key].filter((_, i) => !rows.includes(i + 2));
	},
	refreshAfterWrite: async () => {},
	withSheetLock: <T>(fn: () => Promise<T>) => {
		const run = tail.then(fn);
		tail = run.catch(() => undefined);
		return run;
	}
}));

vi.mock('#lib/server/auth/index.ts', () => ({
	authConfig: () => ({ mode: 'on', sessionSecret: 'x'.repeat(32), bootstrapAdmins: ['boss@example.org'] }),
	startSession: async () => {}
}));

vi.mock('#lib/server/auth/accounts.ts', () => ({
	setPassword: async (email: string) => {
		if (failPassword) throw new Error('store down');
		await store.saveAccount({ email, passwordHash: 'hash', stamp: 'stamp' });
		return 'stamp';
	}
}));

vi.mock('#lib/server/members.ts', () => ({
	readMemberForm: (data: FormData) => ({ values: { name: String(data.get('name')), instrument: 'Bratsche' } }),
	writable: (_table: unknown, values: Values) => values
}));

const { createInvite, findInvite } = await import('#lib/server/auth/invites.ts');
const { actions } = await import('./+page.server.ts');

const join = async (token: string, email: string) => {
	const data = new FormData();
	for (const [key, value] of Object.entries({ name: 'Anna Neu', email, password: 'ein langes Passwort 42', repeat: 'ein langes Passwort 42' })) data.set(key, value);
	const request = new Request('http://localhost/auth/einladung/' + token, { method: 'POST', body: data });
	try {
		return await (actions.default as any)({ params: { token }, request, cookies: {} });
	} catch (thrown) {
		// redirect() throws: a join that worked.
		return thrown;
	}
};

const statusOf = (result: unknown) => (result as { status: number }).status;

describe('joining with an invitation', () => {
	beforeEach(async () => {
		await store.setState('invites', '[]');
		for (const email of ['boss@example.org', 'a@school.org', 'anna@example.org', 'neu@example.org', 'zwei@example.org']) await store.deleteAccount(email);
		tabs.members = [{ email: 'a@example.org', name: 'A', aliases: 'a@school.org' }];
		tabs.requests = [];
		appends = 0;
		failPassword = false;
	});

	it('makes a member and ends the link', async () => {
		const invite = await createInvite({ label: '', groups: 'Streicher', by: 'admin@example.org' });
		expect(statusOf(await join(invite.id, 'neu@example.org'))).toBe(303);
		expect(tabs.members.at(-1)).toMatchObject({ email: 'neu@example.org', groups: 'Streicher' });
		expect(await findInvite(invite.id)).toBeNull();
	});

	it("refuses a bootstrap admin's address (#460)", async () => {
		const invite = await createInvite({ label: '', groups: '', by: '' });
		expect(statusOf(await join(invite.id, 'Boss@Example.org'))).toBe(409);
		expect(appends).toBe(0);
		expect(await store.accountOf('boss@example.org')).toBeFalsy();
		expect(await findInvite(invite.id)).not.toBeNull();
	});

	it("refuses a member's other address (#460)", async () => {
		const invite = await createInvite({ label: '', groups: '', by: '' });
		expect(statusOf(await join(invite.id, 'a@school.org'))).toBe(409);
		expect(appends).toBe(0);
	});

	it('makes one member when submitted twice at once (#463)', async () => {
		const invite = await createInvite({ label: '', groups: '', by: '' });
		const results = await Promise.all([join(invite.id, 'neu@example.org'), join(invite.id, 'zwei@example.org')]);
		expect(results.map(statusOf).sort()).toEqual([303, 410]);
		expect(appends).toBe(1);
	});

	it('can be finished after it failed halfway (#463)', async () => {
		const invite = await createInvite({ label: '', groups: '', by: '' });
		failPassword = true;
		expect(statusOf(await join(invite.id, 'neu@example.org'))).toBe(503);
		expect(await findInvite(invite.id)).not.toBeNull();
		failPassword = false;
		expect(statusOf(await join(invite.id, 'neu@example.org'))).toBe(303);
		// The row from the first try is used, not written again.
		expect(appends).toBe(1);
		expect(tabs.members.filter((row) => row.email === 'neu@example.org')).toHaveLength(1);
	});
});
