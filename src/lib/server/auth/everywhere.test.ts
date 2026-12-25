import { expect, it, vi } from 'vitest';
import { memoryStore } from '../db/memory.ts';

const store = memoryStore();
vi.mock('#lib/server/db/index.ts', () => ({ getStore: () => store }));
vi.mock('#lib/server/repertoire.ts', () => ({ getAccessList: async () => ({ membersByEmail: new Map([['mia@example.org', { aliases: ['mia@schule.example'] }]]) }) }));

const { signOutEverywhere } = await import('./everywhere.ts');

it('ends sessions of every address, apps and the other devices’ notifications, and only theirs (#637)', async () => {
	const device = (endpoint: string, email: string) => store.savePush({ endpoint, email, p256dh: 'k', auth: 'a' } as Parameters<typeof store.savePush>[0]);
	await Promise.all([device('here', 'mia@example.org'), device('lost', 'mia@example.org'), device('ben', 'ben@example.org')]);
	const grant = { client: 'App', redirectHost: 'app.example', scope: 'read', refreshHash: 'h' };
	await store.saveGrant({ id: 'g1', email: 'mia@example.org', ...grant });
	await store.saveGrant({ id: 'g2', email: 'ben@example.org', ...grant });

	await signOutEverywhere('Mia@Example.org', 'here');
	for (const email of ['mia@example.org', 'mia@schule.example']) expect(await store.sessionsEndedAt(email)).toBeGreaterThan(0);
	expect(await store.sessionsEndedAt('ben@example.org')).toBeNull();
	expect((await store.allPush()).map(({ endpoint }) => endpoint).sort()).toEqual(['ben', 'here']);
	expect(await store.grantsOf('mia@example.org')).toEqual([]);
	expect(await store.grantsOf('ben@example.org')).toHaveLength(1);
});
