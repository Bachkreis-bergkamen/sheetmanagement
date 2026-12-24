import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seal } from '../connected-account.ts';
import { memoryStore } from '../db/memory.ts';

/** The mail connection cut by Google (#632), from the failed mail to the maintainers' notice. */
const state = { store: memoryStore(), revoked: false, notices: [] as { to: string[]; title: string; body: string }[] };
const SECRET = 'x'.repeat(32);

vi.mock('../db/index.ts', () => ({ getStore: () => state.store }));
vi.mock('../env.ts', () => ({ appEnv: () => ({ MAINTAINERS: 'dev@example.org' }), isDemo: () => false, orchestra: () => ({ name: 'Musterorchester' }) }));
vi.mock('../auth/index.ts', () => ({ authConfig: () => ({ mode: 'on', bootstrapAdmins: [], sessionSecret: SECRET, problems: [], google: true, clientId: 'id', clientSecret: 'secret' }) }));
// Drive and Calendar aren't set up here: no failure of theirs.
vi.mock('../services.ts', async () => {
	class NotConfiguredError extends Error {}
	return {
		NotConfiguredError,
		getGoogle: () => {
			throw new NotConfiguredError();
		}
	};
});
vi.mock('../push/index.ts', () => ({
	pushReady: () => true,
	notify: async (to: string[], notice: { title: string; body: string }) => (state.notices.push({ to, ...notice }), new Set(to))
}));

vi.stubGlobal('fetch', async (url: string) => {
	if (url.includes('/token')) return state.revoked ? Response.json({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }, { status: 400 }) : Response.json({ access_token: 'token', expires_in: 3600 });
	return Response.json({ id: '1' });
});

const { sendMail, mailError, disconnectMail } = await import('../mail/index.ts');
const { checkConnections } = await import('./check.ts');
const { announceErrors } = await import('./errors.ts');

describe('a mail connection that ends', () => {
	beforeEach(async () => {
		Object.assign(state, { store: memoryStore(), revoked: false, notices: [] });
		// Forgets the account and token kept in memory.
		await disconnectMail();
		await state.store.setState('mail-account', await seal({ email: 'orchester@example.org', origin: 'https://noten.example.org', connectedAt: '2026-12-24', refreshToken: 'refresh' }, SECRET));
		await state.store.savePush({ endpoint: 'https://push.example.org/1', email: 'dev@example.org', p256dh: 'p', auth: 'a' } as never);
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	it('is found by the daily check: one push, and one when it works again', async () => {
		await checkConnections();
		expect(state.notices).toEqual([]);

		state.revoked = true;
		expect((await checkConnections()).ok).toBe(false);
		await checkConnections();
		expect(state.notices).toMatchObject([{ to: ['dev@example.org'], body: expect.stringContaining('neu verbinden') }]);
		expect(await mailError()).toBe('revoked');

		state.revoked = false;
		expect((await checkConnections()).ok).toBe(true);
		await checkConnections();
		expect(state.notices).toHaveLength(2);
		expect(await mailError()).toBeNull();
	});

	it('is told within the hour when a mail fails, once, not again by the daily check', async () => {
		state.revoked = true;
		expect(await sendMail('mia@example.org', 'Probe', 'Morgen um 18 Uhr')).toBe(false);
		expect(JSON.stringify(await state.store.errorLog(1))).not.toMatch(/mia@|Probe|Morgen/);
		await announceErrors();
		await announceErrors();
		await checkConnections();
		expect(state.notices).toHaveLength(1);
	});
});
