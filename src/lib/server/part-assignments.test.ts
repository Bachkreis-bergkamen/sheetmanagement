import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { Right } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { playableInstruments } from '#lib/music/my-parts.ts';
import { formData } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/**
 * The "Stimmenzuteilung" (#262) as saved: who may assign, and what lands in the sheet's tab.
 * Which assignment holds for whom is tested in #lib/music/part-assignments.test.ts.
 */

const sheet = fakeSheet();
vi.mock('./sheet-writes.ts', () => sheet.module);
vi.mock('./sheet-lock.ts', () => ({ withSheetLock: sheet.module.withSheetLock }));
vi.mock('./feedback.ts', () => ({ formText: (data: FormData, name: string, max = 200) => String(data.get(name) ?? '').trim().slice(0, max) }));
vi.mock('./members.ts', () => ({ today: () => '2026-12-20' }));
vi.mock('./repertoire.ts', () => ({ getAccessList: async () => null }));

const egmont = { id: 'egmont', title: 'Egmont', playedAt: ['herbst'], sheet: { title: 'Egmont' } };
const herbst = { id: 'herbst', title: 'Herbstkonzert', sheet: { ref: 'Herbstkonzert 2026' } };
vi.mock('./library.ts', () => ({
	isPastConcert: () => false,
	getLibrary: async () => ({
		today: '2026-12-20',
		concerts: [herbst],
		concertsById: new Map([[herbst.id, herbst]]),
		piecesById: new Map([[egmont.id, egmont]])
	})
}));

const { addAssignment, deleteAssignment, saveOwnPick } = await import('./part-assignments.ts');

const MIA = 'mia@example.org';
const conductor = (...rights: Right[]) =>
	({ auth: 'on', access: { user: { email: 'david@example.org', name: 'David Dirigent' }, member: true, bootstrapAdmin: false, rights: new Set<Right>(['ansehen', ...rights]) } }) as unknown as App.Locals;
const post = (fields: Record<string, string>) => new Request('http://app/stuecke/egmont', { method: 'POST', body: formData(fields) });
const status = async (run: () => Promise<unknown>) => {
	try {
		return await run();
	} catch (error) {
		if (isHttpError(error)) return error.status;
		throw error;
	}
};
const instrument = playableInstruments(config)[0];

beforeEach(() => {
	sheet.tabs.partAssignments = [];
});

describe('who may assign', () => {
	it('the conductor (programmes) and the librarian (pieces), nobody else', async () => {
		expect(await status(() => addAssignment('egmont', post({ who: instrument, part: instrument }), conductor()))).toBe(403);
		expect(await status(() => deleteAssignment(post({ id: 'a1' }), conductor()))).toBe(403);
		const nobody = { auth: 'on', access: { user: null, member: false, bootstrapAdmin: false, rights: new Set() } } as unknown as App.Locals;
		expect(await status(() => addAssignment('egmont', post({ who: instrument, part: instrument }), nobody))).toBe(401);
		expect(sheet.tabs.partAssignments).toEqual([]);
		expect(await addAssignment('egmont', post({ who: instrument, part: instrument }), conductor('stuecke.bearbeiten'))).toEqual({ assignSaved: true });
		expect(await addAssignment('egmont', post({ who: instrument, part: instrument }), conductor('programme.bearbeiten'))).toEqual({ assignSaved: true });
	});
});

describe('addAssignment', () => {
	it('saves who, which part, for this piece or every piece, and who assigned it', async () => {
		await addAssignment('egmont', post({ who: instrument, part: instrument, number: '2', concert: 'Herbstkonzert 2026' }), conductor('programme.bearbeiten'));
		await addAssignment('egmont', post({ who: instrument, part: instrument, everyPiece: 'on' }), conductor('programme.bearbeiten'));
		expect(sheet.tabs.partAssignments).toMatchObject([
			{ who: instrument, piece: 'Egmont', concert: 'Herbstkonzert 2026', by: 'David Dirigent', at: '2026-12-20' },
			{ who: instrument, piece: '', concert: '' }
		]);
		expect(sheet.tabs.partAssignments![0].part).toMatch(/II|2/);
		expect(sheet.tabs.partAssignments![0].id).not.toBe(sheet.tabs.partAssignments![1].id);
	});

	it('refuses an unknown piece, someone not in the list and a concert the piece is not in', async () => {
		const locals = conductor('programme.bearbeiten');
		expect(await status(() => addAssignment('gibt-es-nicht', post({ who: instrument, part: instrument }), locals))).toBe(404);
		expect(await addAssignment('egmont', post({ who: 'fremd@example.org', part: instrument }), locals)).toMatchObject({ status: 400 });
		expect(await addAssignment('egmont', post({ who: instrument, part: instrument, concert: 'Sommerfest' }), locals)).toMatchObject({ status: 400 });
		expect(sheet.tabs.partAssignments).toEqual([]);
	});
});

describe('deleteAssignment', () => {
	it('removes exactly the row with that id, and says when it is already gone', async () => {
		sheet.tabs.partAssignments = [
			{ who: instrument, part: instrument, id: 'a1' },
			{ who: MIA, part: instrument, id: 'a2' }
		];
		const locals = conductor('stuecke.bearbeiten');
		expect(await deleteAssignment(post({ id: 'a2' }), locals)).toEqual({ assignDeleted: true });
		expect(sheet.tabs.partAssignments!.map((row) => row.id)).toEqual(['a1']);
		expect(await deleteAssignment(post({ id: 'a2' }), locals)).toMatchObject({ status: 409 });
		expect(await deleteAssignment(post({ id: '' }), locals)).toMatchObject({ status: 409 });
		expect(sheet.tabs.partAssignments!.map((row) => row.id)).toEqual(['a1']);
	});

	it('answers 409, not a crash, while the sheet has no such tab', async () => {
		delete sheet.tabs.partAssignments;
		expect(await deleteAssignment(post({ id: 'a1' }), conductor('stuecke.bearbeiten'))).toMatchObject({ status: 409 });
	});
});

describe('saveOwnPick (Meine Noten)', () => {
	const concert = { title: 'Herbstkonzert', ref: 'Herbstkonzert 2026' };

	it("replaces the member's own earlier pick, and leaves the conductor's assignment to them alone", async () => {
		sheet.tabs.partAssignments = [
			{ who: MIA, part: 'Bratsche', piece: 'Egmont', concert: concert.ref, by: 'David Dirigent', id: 'from-conductor' },
			{ who: 'ben@example.org', part: 'Cello', piece: 'Egmont', concert: concert.ref, by: 'Eigene Wahl', id: 'ben' }
		];
		await saveOwnPick('Mia@Example.org', concert, 'Egmont', 'Geige II');
		await saveOwnPick(MIA, concert, 'Egmont', 'Geige I');
		const mine = sheet.tabs.partAssignments!.filter((row) => row.who === MIA);
		expect(mine.map((row) => row.part)).toEqual(['Bratsche', 'Geige I']);
		expect(sheet.tabs.partAssignments!.map((row) => row.id)).toContain('ben');
	});

	it('without a part, takes the pick back; with no tab yet there is nothing to take back', async () => {
		await saveOwnPick(MIA, concert, 'Egmont', 'Geige I');
		await saveOwnPick(MIA, concert, 'Egmont', '');
		expect(sheet.tabs.partAssignments).toEqual([]);
		delete sheet.tabs.partAssignments;
		await expect(saveOwnPick(MIA, concert, 'Egmont', '')).resolves.toBeUndefined();
		expect(sheet.tabs.partAssignments).toBeUndefined();
	});
});
