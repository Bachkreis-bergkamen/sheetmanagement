import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from './db/memory.ts';

let store = memoryStore();
vi.mock('./db/index.ts', () => ({ getStore: () => store }));

const { confirmWanted, saveWanted, wantable, wantedForEditor, wantedForWebsite } = await import('./website-wanted.ts');
const START = Date.parse('2027-01-10T12:00:00Z');
const later = (days: number) => START + days * 86_400_000;

beforeEach(() => {
	store = memoryStore();
});

describe('open seats on the website', () => {
	it('are none until someone ticks them, in the words of the app', async () => {
		expect(await wantedForWebsite()).toEqual([]);
		await saveWanted(['A:Fagott', 'EO:Viola'], START);
		expect(await wantedForWebsite()).toEqual([
			{ orchestra: 'EO', instrument: 'Bratsche' },
			{ orchestra: 'A', instrument: 'Fagott' }
		]);
		await saveWanted([], START);
		expect(await wantedForWebsite()).toEqual([]);
	});

	it('are only instruments and orchestras there are, and never the score', async () => {
		await saveWanted(['EO:Partitur', 'EO:Kazoo', 'X:Viola'], START);
		expect(await wantedForWebsite()).toEqual([]);
		expect(wantable()).not.toContain('Partitur');
	});

	it('are asked about after three months, until someone says they still hold', async () => {
		await saveWanted(['EO:Viola'], START);
		expect((await wantedForEditor(later(89))).ask).toBe(false);
		expect((await wantedForEditor(later(90))).ask).toBe(true);
		await confirmWanted(later(90));
		expect((await wantedForEditor(later(91))).ask).toBe(false);
		expect(await wantedForWebsite()).toHaveLength(1);
	});

	it('are not asked about while there are none', async () => {
		expect((await wantedForEditor(START)).ask).toBe(false);
	});
});
