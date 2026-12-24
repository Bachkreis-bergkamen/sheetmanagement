import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';
import { memoryStore } from '#lib/server/db/memory.ts';

/** The forms on /admin (#483): what they save, and what they refuse so nobody is locked out or let in by mistake. */

const sheet = fakeSheet();
const store = memoryStore();
const SECRET = 'nur-fuer-tests-'.repeat(3);
const auth = { mode: 'on' as 'on' | 'off', sessionSecret: SECRET, bootstrapAdmins: [] as string[] };
const invites = { create: vi.fn(), remove: vi.fn() };
vi.mock('#lib/server/sheet-writes.ts', () => sheet.module);
vi.mock('#lib/server/members.ts', async (actual) => ({ ...(await actual<object>()), today: () => '2026-12-20' }));
vi.mock('#lib/server/db/index.ts', () => ({ getStore: () => store }));
vi.mock('#lib/server/auth/index.ts', () => ({ authConfig: () => auth }));
vi.mock('#lib/server/auth/invites.ts', () => ({
	createInvite: (...args: unknown[]) => invites.create(...args),
	removeInvite: (...args: unknown[]) => invites.remove(...args),
	inviteUrl: (origin: string, id: string) => `${origin}/einladung/${id}`
}));
const { addMember, approveRequests, declineRequests, editMember, removeMember } = await import('./members.ts');
const { addRoles, grant, removeRole, revoke, setRole } = await import('./roles.ts');
const { addGroup, removeGroup } = await import('./instrument-groups.ts');
const { accessLink, invite, revokeInvite } = await import('./links.ts');

const post = (fields: FormFields) => new Request('http://app/admin', { method: 'POST', body: formData(fields) });
const refused = (message: string) => ({ status: 400, data: { message } });
const emails = () => sheet.tabs.members!.map((row) => row.email);
const member = (email: string) => sheet.tabs.members!.find((row) => row.email === email)!;

beforeEach(() => {
	Object.assign(auth, { mode: 'on', sessionSecret: SECRET });
	invites.create.mockReset().mockResolvedValue({ id: 'neu1' });
	invites.remove.mockReset();
	Object.assign(sheet.tabs, {
		members: [
			{ email: 'vera@example.org', name: 'Vera Verwaltung', groups: 'Verwaltung', status: 'aktiv' },
			{ email: 'mia@example.org', name: 'Mia Beispiel', instrument: 'Geige', status: 'aktiv', aliases: 'mia.privat@example.org' }
		],
		requests: [
			{ email: 'neu@example.org', name: 'Nele Neu' },
			{ email: 'mia.privat@example.org', name: 'Mia' }
		],
		groups: [{ name: 'Verwaltung' }, { name: 'Notenwart', description: 'Pflegt die Noten' }],
		rights: [
			{ who: 'Verwaltung', right: 'mitglieder.verwalten' },
			{ who: 'mia@example.org', right: 'programme.bearbeiten' }
		],
		instrumentGroups: []
	});
});

describe('requests', () => {
	it('lets someone in and takes the request off the list', async () => {
		expect(await approveRequests(post({ email: 'NEU@example.org' }), 'http://app')).toEqual({ saved: true });
		expect(emails()).toEqual(['vera@example.org', 'mia@example.org', 'neu@example.org']);
		expect(sheet.tabs.requests!.map((row) => row.email)).toEqual(['mia.privat@example.org']);
	});

	it('makes no second member for another address of one who is there (#461)', async () => {
		expect(await approveRequests(post({ email: 'mia.privat@example.org' }), 'http://app')).toEqual({ saved: true });
		expect(emails()).toHaveLength(2);
	});

	it('says so when the request is gone, and declines without adding anyone', async () => {
		expect(await approveRequests(post({ email: 'weg@example.org' }), 'http://app')).toMatchObject(refused(t.admin.requestGone));
		await declineRequests(post({ email: ['neu@example.org', 'mia.privat@example.org'] }));
		expect(sheet.tabs.requests).toEqual([]);
		expect(emails()).toHaveLength(2);
	});
});

describe('members', () => {
	it('are added once, by a valid address that nobody has yet', async () => {
		expect(await addMember(post({ email: 'keine-adresse' }))).toMatchObject(refused(t.admin.invalidEmail));
		expect(await addMember(post({ email: 'Mia@example.org' }))).toMatchObject(refused(t.admin.exists));
		expect(await addMember(post({ email: 'mia.privat@example.org' }))).toMatchObject(refused(t.admin.exists));
		expect(await addMember(post({ email: 'Paul@example.org', name: 'Paul Probe' }))).toEqual({ saved: true });
		expect(member('paul@example.org')).toMatchObject({ name: 'Paul Probe' });
	});

	it('get another address only if it is nobody else’s', async () => {
		const edit = (aliases: string, forApp = false) => editMember(post({ email: 'mia@example.org', name: 'Mia Beispiel', aliases }), forApp);
		expect(await edit('vera@example.org')).toMatchObject(refused(t.admin.aliasTaken('vera@example.org', 'Vera Verwaltung')));
		expect(await edit('quatsch')).toMatchObject(refused(t.admin.aliasInvalid('quatsch')));
		expect(await edit('mia.privat@example.org, mia.neu@example.org')).toEqual({ saved: true });
		expect(member('mia@example.org').aliases).toBe('mia.privat@example.org, mia.neu@example.org');
	});

	it('get no new address from an app acting for the admin, which may only drop one', async () => {
		const edit = (aliases: string) => editMember(post({ email: 'mia@example.org', name: 'Mia Beispiel', aliases }), true);
		expect(await edit('mia.privat@example.org, fremd@example.org')).toMatchObject(refused(t.admin.aliasNotForApps));
		expect(member('mia@example.org').aliases).toBe('mia.privat@example.org');
		expect(await edit('')).toEqual({ saved: true });
		expect(member('mia@example.org').aliases).toBe('');
	});

	it('keep a parent’s children by address, and refuse a name nobody has', async () => {
		const edit = (children: string) => editMember(post({ email: 'vera@example.org', name: 'Vera', group: 'Verwaltung', children }), false);
		expect(await edit('Mia Beispiel')).toEqual({ saved: true });
		expect(member('vera@example.org').children).toBe('mia@example.org');
		expect(await edit('Niemand')).toMatchObject(refused(t.admin.childrenUnknown('Niemand')));
	});

	it('take the rights given to them along when removed (#464)', async () => {
		expect(await removeMember(post({ email: 'mia@example.org' }))).toEqual({ saved: true });
		expect(emails()).toEqual(['vera@example.org']);
		expect(sheet.tabs.rights!.map((row) => row.who)).toEqual(['Verwaltung']);
	});
});

describe('the last one who can manage members (#468)', () => {
	const locked = refused(t.admin.lastManager);

	it('keeps the role, the right and the entry', async () => {
		const before = structuredClone(sheet.tabs);
		expect(await removeMember(post({ email: 'vera@example.org' }))).toMatchObject(locked);
		expect(await editMember(post({ email: 'vera@example.org', name: 'Vera' }), false)).toMatchObject(locked);
		expect(await editMember(post({ email: 'vera@example.org', name: 'Vera', group: 'Verwaltung', status: 'eltern' }), false)).toMatchObject(locked);
		expect(await revoke(post({ who: 'Verwaltung', right: 'mitglieder.verwalten' }))).toMatchObject(locked);
		expect(await setRole(post({ name: 'Verwaltung', right: ['programme.bearbeiten'] }))).toMatchObject(locked);
		expect(await removeRole(post({ name: 'Verwaltung' }))).toMatchObject(locked);
		expect(sheet.tabs).toEqual(before);
	});

	it('may go once someone else can', async () => {
		await grant(post({ who: 'mia@example.org', right: 'mitglieder.verwalten' }));
		expect(await removeRole(post({ name: 'Verwaltung' }))).toEqual({ saved: true });
		expect(sheet.tabs.groups!.map((row) => row.name)).toEqual(['Notenwart']);
	});
});

describe('roles and rights', () => {
	it('gives a right once, to an address or a role', async () => {
		expect(await grant(post({ who: 'Notenwart', right: 'stuecke.bearbeiten' }))).toEqual({ saved: true });
		expect(await grant(post({ who: 'notenwart', right: 'stuecke.bearbeiten' }))).toMatchObject(refused(t.admin.grantExists));
		expect(await grant(post({ who: 'Notenwart', right: 'alles' }))).toMatchObject(refused(t.messages.grantMissing));
		expect(await grant(post({ who: 'mia@', right: 'stuecke.bearbeiten' }))).toMatchObject(refused(t.admin.invalidEmail));
	});

	it('saves a role with its rights, and refuses names it could not be held by (#466)', async () => {
		expect(await setRole(post({ name: 'Notenwart', description: 'Neu', right: ['stuecke.bearbeiten', 'ansehen'] }))).toEqual({ saved: true });
		expect(sheet.tabs.groups!.find((row) => row.name === 'Notenwart')!.description).toBe('Neu');
		expect(sheet.tabs.rights!.filter((row) => row.who === 'Notenwart').map((row) => row.right)).toEqual(['stuecke.bearbeiten']);
		expect(await setRole(post({ name: 'Noten (alt)' }))).toMatchObject(refused(t.admin.roleNameSigns));
		expect(await setRole(post({ name: 'mia@example.org' }))).toMatchObject(refused(t.admin.roleNameMissing));
	});

	it('adds the missing preset roles without doubling those there', async () => {
		await addRoles();
		const names = sheet.tabs.groups!.map((row) => row.name);
		expect(new Set(names).size).toBe(names.length);
		await addRoles();
		expect(sheet.tabs.groups!.map((row) => row.name)).toEqual(names);
	});
});

describe('instrument groups', () => {
	it('keep the presets in effect with the first own row, and delete only the row meant', async () => {
		expect(await addGroup(post({ part: 'Bläser', players: '' }))).toMatchObject(refused(t.admin.groupMissing));
		expect(await addGroup(post({ part: 'Bläser', players: 'Oboe, Horn', mutual: 'on' }))).toEqual({ saved: true });
		const rows = sheet.tabs.instrumentGroups!;
		expect(rows.at(-1)).toMatchObject({ part: 'Bläser', players: 'Oboe, Horn', mutual: 'TRUE' });
		const row = String(rows.length + 1);
		// The row moved meanwhile: its number now belongs to another part.
		expect(await removeGroup(post({ row, part: 'Streicher' }))).toMatchObject(refused(t.admin.groupGone));
		expect(await removeGroup(post({ row, part: 'Bläser' }))).toEqual({ saved: true });
		expect(sheet.tabs.instrumentGroups!.some((one) => one.part === 'Bläser')).toBe(false);
	});
});

describe('ways in', () => {
	const link = (mode: string) => accessLink(post({ email: 'mia@example.org', mode }), 'https://noten.example');

	it('makes, shows and revokes a personal link, and showing never makes one (#462)', async () => {
		expect(await link('show')).toMatchObject(refused(t.admin.linkGone));
		const made = await link('new');
		expect(made).toMatchObject({ saved: true, link: { email: 'mia@example.org', url: expect.stringMatching(/^https:\/\/noten\.example\/auth\/link\//) } });
		expect(await link('show')).toEqual(made);
		expect(await link('revoke')).toEqual({ saved: true });
		expect(await link('show')).toMatchObject(refused(t.admin.linkGone));
		expect(await link('new')).not.toEqual(made);
	});

	it('invites with the roles ticked, in the admin’s name, and takes it back', async () => {
		const made = await invite(post({ label: 'Aushilfe', group: ['Notenwart', 'Notenwart'] }), 'https://noten.example', 'vera@example.org');
		expect(made).toEqual({ invited: { id: 'neu1', url: 'https://noten.example/einladung/neu1' } });
		expect(invites.create).toHaveBeenCalledWith({ label: 'Aushilfe', groups: 'Notenwart', by: 'vera@example.org' });
		expect(await revokeInvite(post({ id: 'neu1' }))).toEqual({ inviteRevoked: true });
		expect(invites.remove).toHaveBeenCalledWith('neu1');
	});

	it('gives out nothing while sign-in is off', async () => {
		auth.mode = 'off';
		expect(await link('new')).toMatchObject(refused(t.admin.linkUnavailable));
		expect(await invite(post({}), 'https://noten.example', '')).toMatchObject(refused(t.admin.linkUnavailable));
		expect(invites.create).not.toHaveBeenCalled();
	});
});
