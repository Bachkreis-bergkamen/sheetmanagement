import { describe, expect, it } from 'vitest';
import { canSwitch, orchestrasAfter, rolesLeft, switchCells, undoable, type OrchestraSwitch } from './orchestra-switch.ts';

const ORDER = ['EO', 'A', 'B'];
const cells = (orchestras: string, status = 'aktiv', pausedUntil = '') => ({ orchestras, status, pausedUntil });

describe('the switch of orchestras', () => {
	it('offers who plays in the orchestra now, not parents or those who stopped', () => {
		const who = (orchestras: string[], status: string) => canSwitch({ orchestras, status } as never, 'B');
		expect([who(['B'], 'aktiv'), who(['B'], 'pausiert'), who(['A'], 'aktiv'), who([], 'aktiv'), who(['B'], 'inaktiv'), who(['B'], 'eltern')]).toEqual([true, true, false, false, false, false]);
	});

	it('swaps one orchestra and keeps the others, each once and in order', () => {
		expect(orchestrasAfter(['B'], 'B', 'A', ORDER)).toEqual(['A']);
		expect(orchestrasAfter(['A', 'B'], 'B', 'A', ORDER)).toEqual(['A']);
		expect(orchestrasAfter(['A', 'Big Band'], 'A', 'EO', ORDER)).toEqual(['EO', 'Big Band']);
	});

	it('sets inactive without touching the orchestras, and ends a pause', () => {
		expect(switchCells(cells('A', 'pausiert', '2027-09-01'), 'A', null, ORDER)).toEqual(cells('A', 'inaktiv'));
		expect(switchCells(cells('A', 'pausiert', '2027-09-01'), 'A', 'EO', ORDER)).toEqual(cells('EO', 'pausiert', '2027-09-01'));
	});

	it('names roles held for the old orchestra only', () => {
		const roles = [{ name: 'Dirigat', orchestras: ['A', 'B'] }, { name: 'Orga', orchestras: [] }, { name: 'Notenwart', orchestras: ['EO'] }];
		expect(rolesLeft(roles, 'B').map((role) => role.name)).toEqual(['Dirigat']);
	});

	it('undoes only rows still as the switch left them', () => {
		const done: OrchestraSwitch = { at: '', from: 'B', to: 'A', members: ['mia', 'ben', 'weg'].map((email) => ({ email, before: cells('B'), after: cells('A') })) };
		const now: Record<string, ReturnType<typeof cells>> = { mia: cells('A'), ben: cells('A, EO') };
		expect(undoable(done, (email) => now[email]).map((member) => member.email)).toEqual(['mia']);
	});
});
