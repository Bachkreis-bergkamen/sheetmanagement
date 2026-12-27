import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { memoryStore } from '#lib/server/db/memory.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { MemoryNewcomerStore } from './newcomers-store.ts';

/** Requests to play along (#621): answered, invited with everything filled in, and gone in time. */

const state = vi.hoisted(() => {
	Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env: { DB: {} } } });
	return { newcomers: null as unknown, store: null as unknown, mode: 'on' };
});
vi.mock('./env.ts', () => ({ isDemo: () => false }));
vi.mock('./feature-store.ts', () => ({ demoState: () => () => null, featureStore: () => () => state.newcomers }));
vi.mock('./db/index.ts', () => ({ getStore: () => state.store }));
vi.mock('./auth/index.ts', () => ({ authConfig: () => ({ mode: state.mode }) }));
vi.mock('./members.ts', () => ({ today: () => '2027-03-10' }));

const { answerNewcomer, inviteNewcomer, newcomersPage, pruneNewcomers, removeNewcomer, waitingNewcomers } = await import('./newcomers.ts');
const { findInvite, openInvites } = await import('./auth/invites.ts');

const post = (fields: FormFields) => new Request('http://app/admin/mitspielen', { method: 'POST', body: formData(fields) });
const names = async () => (await newcomersPage()).people.map((person) => person.name);

beforeEach(async () => {
	const newcomers = new MemoryNewcomerStore();
	Object.assign(state, { newcomers, store: memoryStore(), mode: 'on' });
	await newcomers.add({ email: 'nele@x.org', name: 'Nele', instrument: 'Fagott', orchestra: 'A', askedAt: '2027-03-01T10:00:00.000Z' });
	await newcomers.add({ email: 'alt@x.org', name: 'Alt', instrument: 'Horn', orchestra: '', askedAt: '2027-01-01T10:00:00.000Z' });
});

describe('requests to play along', () => {
	it('wait until they are answered, which can be taken back', async () => {
		expect((await waitingNewcomers()).map((person) => person.name)).toEqual(['Nele']);
		await answerNewcomer(post({ email: 'Nele@x.org' }));
		expect(await waitingNewcomers()).toEqual([]);
		expect(await names()).toEqual(['Nele']);
		await answerNewcomer(post({ email: 'nele@x.org', offen: '1' }));
		expect(await waitingNewcomers()).toHaveLength(1);
	});

	it('become an invitation with name, address and instrument, and are deleted', async () => {
		const answer = (await inviteNewcomer(post({ email: 'nele@x.org' }), 'http://app', 'vera@x.org')) as { invited: { url: string } };
		const [invite] = await openInvites();
		expect(answer.invited).toEqual({ email: 'nele@x.org', name: 'Nele', url: `http://app/auth/einladung/${invite.id}` });
		expect(await findInvite(invite.id)).toMatchObject({ label: 'Nele, Fagott', groups: '', orchestra: 'A', person: { name: 'Nele', email: 'nele@x.org', instrument: 'Fagott' } });
		expect(invite.group).toBeUndefined();
		expect(await names()).toEqual([]);
		expect(await inviteNewcomer(post({ email: 'nele@x.org' }), 'http://app', 'vera@x.org')).toMatchObject({ status: 404, data: { message: t.newcomers.gone } });
	});

	it('stay when no invitation can be made', async () => {
		state.mode = 'off';
		expect(await inviteNewcomer(post({ email: 'nele@x.org' }), 'http://app', '')).toMatchObject({ status: 400 });
		expect(await names()).toEqual(['Nele']);
	});

	it('leave no expired invitation behind', async () => {
		const { createInvite } = await import('./auth/invites.ts');
		await createInvite({ label: 'Alt, Horn', groups: '', by: '', person: { name: 'Alt', email: 'alt@x.org', instrument: 'Horn' } }, Date.now() - 20 * 86_400_000);
		await pruneNewcomers();
		expect(await (state.store as ReturnType<typeof memoryStore>).getState('invites')).toBe('[]');
	});

	it('are gone after 60 days, or when removed', async () => {
		expect(await names()).not.toContain('Alt');
		await pruneNewcomers();
		expect((await (state.newcomers as MemoryNewcomerStore).list()).map((person) => person.name)).toEqual(['Nele']);
		await removeNewcomer(post({ email: 'nele@x.org' }));
		expect(await names()).toEqual([]);
	});
});
