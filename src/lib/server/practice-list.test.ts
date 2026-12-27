import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '#lib/config/index.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';

/** The practice list (#603): who may change it, and what the Übebereich shows of it. */

const on = { drills: true };
const part = (id: string, instrument: string, number?: number) => ({ id, label: `${instrument} ${number ?? ''}`.trim(), instruments: [instrument], voices: [{ instrument, numbers: number ? [number] : [] }], mimeType: 'application/pdf', status: 'ok', notes: [], movements: [] });
const pieces = new Map<string, unknown>([
	['egmont', { id: 'egmont', title: 'Egmont-Ouvertüre', detail: { sections: [], parts: [part('v1', 'Geige', 1), part('v2', 'Geige', 2)] } }],
	['jesu', { id: 'jesu', title: 'Jesu bleibet' }]
]);

vi.mock('cloudflare:workers', () => ({ env: {} }));
vi.mock('./env.ts', () => ({ isDemo: () => true, isOn: () => on.drills }));
vi.mock('./feedback.ts', () => ({ feedbackUser: (locals: App.Locals) => (locals.access.member ? locals.access.user : null) }));
vi.mock('./library.ts', () => ({ getLibrary: async () => ({ piecesById: pieces }) }));

const { listedPieces, myPracticeList, practiceListOf, savePracticeList } = await import('./practice-list.ts');
const { resetDemoStores } = await import('./feature-store.ts');

const mia = { access: { user: { email: 'Mia@x.org', name: 'Mia' }, member: true } } as unknown as App.Locals;
const paul = { access: { user: { email: 'paul@x.org', name: 'Paul' }, member: true } } as unknown as App.Locals;
const stranger = { access: { user: null, member: false } } as unknown as App.Locals;
const post = (fields: FormFields) => new Request('http://app/', { method: 'POST', body: formData(fields) });

beforeEach(() => {
	on.drills = true;
	resetDemoStores();
});

describe('the practice list', () => {
	it('is changed and read by the member alone', async () => {
		expect(await savePracticeList(mia, post({ stueck: 'egmont', an: '1' }))).toEqual({ listed: true });
		expect(await practiceListOf(mia)).toEqual(['egmont']);
		expect(await practiceListOf(paul)).toEqual([]);
		expect(await practiceListOf(stranger)).toBeNull();
		expect(await myPracticeList('mia@x.org')).toEqual(['Egmont-Ouvertüre']);
		expect(await savePracticeList(mia, post({ stueck: 'egmont' }))).toEqual({ listed: false });
		expect(await practiceListOf(mia)).toEqual([]);
	});

	it('refuses strangers and pieces the archive has not got, but lets those be taken off', async () => {
		expect(await savePracticeList(stranger, post({ stueck: 'egmont', an: '1' }))).toMatchObject({ status: 403 });
		expect(await savePracticeList(mia, post({ stueck: 'weg', an: '1' }))).toMatchObject({ status: 404 });
		expect(await savePracticeList(mia, post({ stueck: 'weg' }))).toEqual({ listed: false });
	});

	it('is off with the Übebereich', async () => {
		on.drills = false;
		expect(await practiceListOf(mia)).toBeNull();
		expect(await savePracticeList(mia, post({ stueck: 'egmont', an: '1' }))).toMatchObject({ status: 404 });
	});
});

describe('listedPieces', () => {
	const library = { piecesById: pieces } as unknown as Parameters<typeof listedPieces>[0];

	it("opens the member's own part, or the piece when there is none", () => {
		expect(listedPieces(library, ['egmont', 'jesu'], 'Geige II', config)).toEqual([
			{ id: 'egmont', title: 'Egmont-Ouvertüre', part: 'Geige 2', href: '/ueben/v2' },
			{ id: 'jesu', title: 'Jesu bleibet', part: null, href: '/stuecke/jesu' }
		]);
	});

	it('leaves out pieces no longer in the archive', () => {
		expect(listedPieces(library, ['weg'], 'Geige II', config)).toEqual([]);
	});
});
