import { describe, expect, it } from 'vitest';
import { isOrchestrasProgram, orchestraInitials, planShortcuts, programFor, wantedFolders } from './current-program.ts';

describe('which programme folder belongs to a concert', () => {
	it('abbreviates orchestras the usual way', () => {
		expect(orchestraInitials('Ehemaligenorchester')).toBe('EO');
		expect(orchestraInitials('A-Orchester')).toBe('AO');
		expect(orchestraInitials('Junges Orchester')).toBe('JO');
	});

	it('matches the short name, the start or the initials', () => {
		expect(isOrchestrasProgram('Ehemaligenorchester', 'EO')).toBe(true);
		expect(isOrchestrasProgram('A-Orchester', 'A')).toBe(true);
		expect(isOrchestrasProgram('Kammerchor', 'kammerchor')).toBe(true);
		expect(isOrchestrasProgram('B-Orchester', 'A')).toBe(false);
		expect(isOrchestrasProgram('Ehemaligenorchester', '')).toBe(false);
	});

	it('never takes another orchestra’s programme', () => {
		expect(programFor(['Ehemaligenorchester', 'A-Orchester'], 'A')).toBe('A-Orchester');
		expect(programFor(['Ehemaligenorchester'], 'B')).toBeUndefined();
		expect(programFor(['Ehemaligenorchester', 'A-Orchester'], 'B')).toBeUndefined();
	});

	it('takes the only programme for a concert without an orchestra', () => {
		expect(programFor(['Ehemaligenorchester'], undefined)).toBe('Ehemaligenorchester');
		expect(programFor(['Ehemaligenorchester', 'A-Orchester'], undefined)).toBeUndefined();
	});
});

describe('planShortcuts', () => {
	const egmont = { folderId: 'egmont', pieceId: 'egmont', name: 'Egmont' };
	const grieg = { folderId: 'grieg', pieceId: 'grieg', name: 'Morgenstimmung' };

	it('adds what is missing and takes out what left the programme', () => {
		const plan = planShortcuts(
			[
				{ id: 's1', name: 'Egmont', targetId: 'egmont' },
				{ id: 's2', name: 'Bolero', targetId: 'bolero' },
				{ id: 'f1', name: 'Ablauf.pdf' }
			],
			[egmont, grieg]
		);
		expect(plan.create).toEqual([grieg]);
		expect(plan.trash.map((entry) => entry.id)).toEqual(['s2']);
		expect(plan.keep).toBe(1);
	});

	it('never touches files and folders, only shortcuts', () => {
		const plan = planShortcuts([{ id: 'real', name: 'Egmont (Kopie)' }], [egmont]);
		expect(plan.trash).toEqual([]);
		expect(plan.create).toEqual([egmont]);
	});

	it('leaves a programme linked inside the programme alone', () => {
		const plan = planShortcuts([{ id: 's1', name: 'Programm A-Orchester', targetId: 'a-orchester', program: true }], [egmont]);
		expect(plan.trash).toEqual([]);
		expect(plan.create).toEqual([egmont]);
	});

	it('links a piece once, even when it is twice in the programme or twice in the folder', () => {
		const plan = planShortcuts(
			[
				{ id: 's1', name: 'Egmont', targetId: 'egmont' },
				{ id: 's2', name: 'Egmont', targetId: 'egmont' }
			],
			[egmont, grieg, grieg]
		);
		expect(plan.trash.map((entry) => entry.id)).toEqual(['s2']);
		expect(plan.create).toEqual([grieg]);
	});
});

describe('a programme playing only some movements (#361)', () => {
	const section = (movement: number) => ({ key: `s${movement}`, label: `${movement}. Satz`, kind: 'movement' as const, movement, folderId: `dvorak-${movement}`, partCount: 1 });
	const dvorak = { id: 'dvorak', folderName: 'Dvořák 9', sections: [section(1), section(2), section(4)] };

	it('links those movements’ folders, so the folder shows what is played', () => {
		expect(wantedFolders(dvorak, { movements: [1, 4] })).toEqual([
			{ folderId: 'dvorak-1', pieceId: 'dvorak', name: 'Dvořák 9 - 1. Satz' },
			{ folderId: 'dvorak-4', pieceId: 'dvorak', name: 'Dvořák 9 - 4. Satz' }
		]);
	});

	it('links the whole piece when it is played whole', () => {
		const whole = [{ folderId: 'dvorak', pieceId: 'dvorak', name: 'Dvořák 9' }];
		expect(wantedFolders(dvorak, {})).toEqual(whole);
		expect(wantedFolders(dvorak, { movements: [1, 2, 4] })).toEqual(whole);
		expect(wantedFolders(dvorak, { movements: [7] })).toEqual(whole);
	});

	it('swaps the whole piece’s shortcut for the movements’', () => {
		const plan = planShortcuts([{ id: 's1', name: 'Dvořák 9', targetId: 'dvorak' }], wantedFolders(dvorak, { movements: [2] }));
		expect(plan.trash.map((entry) => entry.id)).toEqual(['s1']);
		expect(plan.create.map((piece) => piece.folderId)).toEqual(['dvorak-2']);
	});
});
