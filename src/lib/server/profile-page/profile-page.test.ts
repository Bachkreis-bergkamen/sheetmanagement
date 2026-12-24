import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { memoryStore } from '#lib/server/db/memory.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** The forms on /profil (#483): they only ever change the signed-in member's own things. */

const sheet = fakeSheet();
const store = memoryStore();
const photos = { answer: vi.fn() };
vi.mock('#lib/server/sheet-writes.ts', () => sheet.module);
vi.mock('#lib/server/env.ts', () => ({ isOn: () => true, isDemo: () => false, appEnv: () => ({}) }));
vi.mock('#lib/server/members.ts', async (actual) => ({ ...(await actual<object>()), today: () => '2026-12-20' }));
vi.mock('#lib/server/db/index.ts', () => ({ getStore: () => store }));
vi.mock('#lib/server/photos.ts', () => ({ answerPhotos: (...args: unknown[]) => photos.answer(...args) }));
vi.mock('#lib/server/auth/accounts.ts', () => ({ setPassword: vi.fn(), withinAttempts: vi.fn() }));
vi.mock('#lib/server/auth/index.ts', () => ({ authConfig: () => ({ mode: 'on', sessionSecret: 'nur-fuer-tests-'.repeat(3) }), currentSession: async () => null, startSession: vi.fn() }));

const { savePhotoConsent, savePractice, deletePracticeTime } = await import('./choices.ts');
const { saveMember } = await import('./member.ts');
const { changeAccessLink, renewFeed, revokeFeed } = await import('./sign-in.ts');

const mia = { auth: 'on', access: { user: { email: 'Mia@example.org', name: 'Mia' } } } as unknown as App.Locals;
const stranger = { auth: 'on', access: { user: null } } as unknown as App.Locals;
const post = (fields: FormFields = {}) => new Request('http://app/profil', { method: 'POST', body: formData(fields) });
const cookies = {} as Parameters<typeof changeAccessLink>[2];
const member = (email: string) => sheet.tabs.members!.find((row) => row.email === email)!;

beforeEach(() => {
	photos.answer.mockReset().mockResolvedValue(true);
	Object.assign(sheet.tabs, {
		members: [
			{ email: 'ole@example.org', name: 'Ole Beispiel', status: 'aktiv', feedVersion: '4' },
			{ email: 'mia@example.org', name: 'Mia Beispiel', instrument: 'Geige', status: 'aktiv', groups: 'Notenwart' }
		]
	});
});

describe('who may change something', () => {
	it('sends anyone not signed in to the sign-in page', async () => {
		const toSignIn = { status: 303, location: '/anmelden' };
		await expect(saveMember(stranger, post({ name: 'X' }))).rejects.toMatchObject(toSignIn);
		await expect(savePractice(stranger, post({ on: 'true' }))).rejects.toMatchObject(toSignIn);
		await expect(renewFeed(stranger)).rejects.toMatchObject(toSignIn);
		await expect(changeAccessLink(stranger, post({ mode: 'new' }), cookies, 'http://app')).rejects.toMatchObject(toSignIn);
	});
});

describe('own details', () => {
	it('saves the own row and leaves the groups and everyone else alone', async () => {
		expect(await saveMember(mia, post({ name: 'Mia Neu', status: 'aktiv', email: 'ole@example.org', groups: 'Verwaltung' }))).toEqual({ saved: true });
		expect(member('mia@example.org')).toMatchObject({ name: 'Mia Neu', groups: 'Notenwart' });
		expect(member('ole@example.org').name).toBe('Ole Beispiel');
	});

	it("doesn't let a player turn into a parent, or a parent into a player", async () => {
		await saveMember(mia, post({ name: 'Mia Beispiel', status: 'eltern' }));
		expect(member('mia@example.org').status).toBe('aktiv');
		member('mia@example.org').status = 'eltern';
		await saveMember(mia, post({ name: 'Mia Mutter', status: 'aktiv' }));
		expect(member('mia@example.org')).toMatchObject({ name: 'Mia Mutter', status: 'eltern' });
	});

	it('says so when the row is gone', async () => {
		sheet.tabs.members = [];
		expect(await saveMember(mia, post({ name: 'Mia', status: 'aktiv' }))).toMatchObject({ status: 404, data: { message: t.profile.gone } });
	});
});

describe('links', () => {
	it('renews and revokes the own calendar link only', async () => {
		expect(await renewFeed(mia)).toEqual({ feedSaved: true });
		expect(Number(member('mia@example.org').feedVersion)).toBe(1);
		await revokeFeed(mia);
		expect(Number(member('mia@example.org').feedVersion)).toBeLessThan(0);
		expect(member('ole@example.org').feedVersion).toBe('4');
	});

	it('makes an access link, shows the same one again, and revokes it', async () => {
		const made = await changeAccessLink(mia, post({ mode: 'new' }), cookies, 'http://app');
		expect(made).toMatchObject({ link: expect.stringContaining('http://app/auth/link/') });
		expect(await changeAccessLink(mia, post({ mode: 'show' }), cookies, 'http://app')).toEqual(made);
		expect(await changeAccessLink(mia, post({ mode: 'revoke' }), cookies, 'http://app')).toEqual({ linkRevoked: true });
		expect(await changeAccessLink(mia, post({ mode: 'alles' }), cookies, 'http://app')).toMatchObject({ status: 400 });
	});
});

describe('choices', () => {
	it('turns practice time on and forgets it, for the member only', async () => {
		await savePractice(mia, post({ on: 'true' }));
		expect(await store.practiceOn('mia@example.org')).toBe(true);
		expect(await deletePracticeTime(mia)).toEqual({ practiceDeleted: true });
		expect(await store.practiceOf('mia@example.org')).toEqual([]);
	});

	it("takes only a yes or no for photos, and leaves a young player's answer to the parents", async () => {
		expect(await savePhotoConsent(mia, post({ allowed: 'vielleicht' }))).toMatchObject({ status: 400 });
		expect(photos.answer).not.toHaveBeenCalled();
		expect(await savePhotoConsent(mia, post({ allowed: 'no' }))).toEqual({ photoSaved: true });
		expect(photos.answer).toHaveBeenCalledWith('mia@example.org', 'mia@example.org', false);
		photos.answer.mockResolvedValue(false);
		expect(await savePhotoConsent(mia, post({ allowed: 'yes' }))).toMatchObject({ status: 403, data: { photoMessage: t.photos.byParents } });
	});
});
