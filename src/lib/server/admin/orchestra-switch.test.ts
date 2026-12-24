import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { memoryStore } from '#lib/server/db/memory.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** Switching the orchestra of many members at once, and taking it back (#618). */

const sheet = fakeSheet();
let store = memoryStore();
vi.mock('#lib/server/sheet-writes.ts', () => sheet.module);
vi.mock('#lib/server/repertoire.ts', () => ({ getAccessList: async () => null }));
vi.mock('#lib/server/db/index.ts', () => ({ getStore: () => store }));

const { forgetInSwitch, switchOrchestra, switchPage, undoSwitch } = await import('./orchestra-switch.ts');

const [OLD, YOUNG] = config.orchestras;
const post = (fields: FormFields) => new Request('http://app/admin/orchesterwechsel', { method: 'POST', body: formData(fields) });
const emails = Array.from({ length: 30 }, (_, i) => `m${i}@x.org`);
const member = (email: string) => sheet.tabs.members!.find((row) => row.email === email)!;

beforeEach(() => {
	store = memoryStore();
	sheet.tabs.members = [
		{ email: 'vera@x.org', name: 'Vera', groups: 'Verwaltung', orchestras: YOUNG, status: 'aktiv' },
		...emails.map((email) => ({ email, name: email, orchestras: YOUNG, status: 'aktiv' }))
	];
	sheet.tabs.rights = [{ who: 'Verwaltung', right: 'mitglieder.verwalten' }];
});

describe('the switch', () => {
	it('moves thirty members in one save, and undoes it once', async () => {
		expect(await switchOrchestra(post({ von: YOUNG, nach: OLD, mitglied: emails }))).toEqual({ saved: true });
		expect(emails.every((email) => member(email).orchestras === OLD)).toBe(true);
		expect(member('vera@x.org').orchestras).toBe(YOUNG);
		expect((await switchPage()).last).toMatchObject({ from: YOUNG, to: OLD, count: 30 });

		// Edited meanwhile: stays.
		member(emails[0]).status = 'pausiert';
		expect(await undoSwitch()).toEqual({ undone: true, left: 1 });
		expect(member(emails[0]).orchestras).toBe(OLD);
		expect(emails.slice(1).every((email) => member(email).orchestras === YOUNG)).toBe(true);
		expect(await undoSwitch()).toMatchObject({ status: 400, data: { message: t.orchestraSwitch.noUndo } });
	});

	it('sets members inactive', async () => {
		await switchOrchestra(post({ von: YOUNG, nach: 'inaktiv', mitglied: emails[0] }));
		expect(member(emails[0])).toMatchObject({ orchestras: YOUNG, status: 'inaktiv' });
	});

	it('saves nobody when one of them no longer fits, or nothing is chosen', async () => {
		member(emails[1]).orchestras = OLD;
		expect(await switchOrchestra(post({ von: YOUNG, nach: OLD, mitglied: emails }))).toMatchObject({ data: { message: t.orchestraSwitch.changed } });
		expect(member(emails[0]).orchestras).toBe(YOUNG);
		expect(await switchOrchestra(post({ von: YOUNG, nach: OLD }))).toMatchObject({ data: { message: t.orchestraSwitch.nobody } });
		expect(await switchOrchestra(post({ von: YOUNG, nach: YOUNG, mitglied: emails[0] }))).toMatchObject({ data: { message: t.orchestraSwitch.choose } });
		expect(await switchOrchestra(post({ von: YOUNG, nach: 'XY', mitglied: emails[0] }))).toMatchObject({ data: { message: t.orchestraSwitch.choose } });
	});

	it('keeps no deleted member for the undo', async () => {
		await switchOrchestra(post({ von: YOUNG, nach: OLD, mitglied: emails.slice(0, 2) }));
		await forgetInSwitch(emails[0]);
		expect(await store.getState('orchestra-switch')).not.toContain(emails[0]);
		expect((await switchPage()).last?.count).toBe(1);
	});
});
