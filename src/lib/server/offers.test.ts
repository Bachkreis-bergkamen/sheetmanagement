import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { OFFER_MAX_BYTES } from '#lib/offers/offers.ts';
import type { Library } from '#lib/server/library.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { memoryStore } from './db/memory.ts';

/** Parts members upload: seen by nobody else until someone who looks after the music confirms them. */

const part = (label: string, instrument: string, numbers: number[] = [], status = 'ok') => ({ id: label, label, status, section: '', kind: 'stimme', instruments: [instrument], voices: [{ instrument, numbers }] });
const piece = { id: 'egmont', title: 'Egmont', detail: { parts: [part('Bratsche', 'Viola'), part('Flöte I', 'Flöte', [1], 'missing')] } };
const library = { pieces: [piece], piecesById: new Map([['egmont', piece]]) } as unknown as Library;
const reports: Record<string, unknown>[] = [];
const intoArchive = vi.fn();
const setStatus = vi.fn();
const notify = vi.fn();
let budget = 1000;

class FolderError extends Error {
	constructor(readonly status: number, message: string) {
		super(message);
	}
}
let store = memoryStore();
vi.mock('./env.ts', () => ({ isDemo: () => true, appEnv: () => ({}) }));
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./album.ts', () => ({ albumStore: async () => ({}), photoFiles: () => null, storageUse: async () => ({ stored: 0, budget }) }));
vi.mock('./auth/index.ts', () => ({ authConfig: () => ({ mode: 'on', bootstrapAdmins: ['vera@example.org'] }) }));
vi.mock('./library.ts', () => ({ getLibrary: async () => library, isPastConcert: () => false }));
vi.mock('./members.ts', () => ({ today: () => '2026-12-27' }));
vi.mock('./sheet-writes.ts', () => ({ SheetLayoutError: class extends Error {} }));
vi.mock('./repertoire.ts', () => ({ getFeedback: async () => ({ tables: {}, reports }), getAccessList: async () => null }));
vi.mock('./push/index.ts', () => ({ notify: (...args: unknown[]) => notify(...args), notifyLater: (_what: string, work: () => Promise<unknown>) => void work() }));
vi.mock('./piece-folder.ts', () => ({ FolderError, takesParts: () => true, partFileName: () => 'Egmont - Flöte I.pdf', addPartFile: (...args: unknown[]) => intoArchive(...args) }));
vi.mock('./feedback.ts', () => ({
	feedbackUser: (locals: App.Locals) => locals.access.user,
	formText: (form: FormData, name: string, max = 200) => String(form.get(name) ?? '').trim().slice(0, max),
	addScanWish: vi.fn(),
	setReportStatus: (...args: unknown[]) => setStatus(...args)
}));

const { acceptOffer, addOffer, declineOffer, offerFile, ownOffers, waitingOffers, withdrawOffer } = await import('./offers.ts');
const { resetDemoStores } = await import('./feature-store.ts');

const person = (email: string, ...rights: string[]) => ({ access: { user: { email, name: email }, rights: new Set(rights) } }) as unknown as App.Locals;
const [ida, ole, vera] = [person('ida@example.org'), person('ole@example.org'), person('vera@example.org', 'stuecke.bearbeiten')];
const PDF = '%PDF-1.7 Flöte';
const upload = (query = 'instrument=Flöte&nummer=1', body: BodyInit = PDF, who = ida) => {
	const url = new URL(`http://app/api/stimmen/hochgeladen?stueck=egmont&${query}`);
	return addOffer(who, url, new Request(url, { method: 'POST', body }));
};
const post = (fields: FormFields) => new Request('http://app/meldungen', { method: 'POST', body: formData(fields) });
const firstId = async () => (await waitingOffers())[0].id;

beforeEach(() => {
	resetDemoStores();
	store = memoryStore();
	reports.length = 0;
	budget = 1000;
	intoArchive.mockReset().mockResolvedValue('Egmont - Flöte I.pdf');
	setStatus.mockReset().mockResolvedValue(true);
	notify.mockReset().mockResolvedValue(new Set());
});

describe('uploading a part', () => {
	it('keeps it for a look, and tells those who look after the music', async () => {
		expect(await upload('instrument=Flöte&nummer=1&hinweis=aus der Mappe')).toEqual({ part: 'Flöte I' });
		expect(await waitingOffers()).toMatchObject([{ pieceId: 'egmont', part: 'Flöte I', email: 'ida@example.org', comment: 'aus der Mappe', status: 'waiting' }]);
		expect(intoArchive).not.toHaveBeenCalled();
		await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(['vera@example.org'], expect.objectContaining({ title: t.offers.push.newTitle })));
	});

	it.each([
		['a part the archive has', 'instrument=Viola', PDF, 400],
		['no instrument', 'instrument=Kazoo', PDF, 400],
		['something that is no PDF', 'instrument=Flöte&nummer=1', '<html>', 400],
		['more than a part can be', 'instrument=Flöte&nummer=1', new Uint8Array(OFFER_MAX_BYTES + 1), 413]
	])('refuses %s', async (_what, query, body, status) => {
		await expect(upload(query, body)).rejects.toMatchObject({ status });
		expect(await waitingOffers()).toEqual([]);
	});

	it('refuses the same part twice, and anything once the storage is full', async () => {
		await upload();
		await expect(upload(undefined, PDF, ole)).rejects.toMatchObject({ status: 409, body: { message: t.offers.problems.already('Flöte I') } });
		budget = 5;
		await expect(upload('instrument=Horn')).rejects.toMatchObject({ status: 507 });
	});

	it('shows the PDF to its sender and those who confirm it, to nobody else', async () => {
		await upload();
		const id = await firstId();
		for (const who of [ida, vera]) expect(await (await offerFile(who, id)).text()).toBe(PDF);
		await expect(offerFile(ole, id)).rejects.toMatchObject({ status: 404 });
		await expect(withdrawOffer(ole, id)).rejects.toMatchObject({ status: 404 });
		await expect(withdrawOffer(vera, id)).rejects.toMatchObject({ status: 403 });
		await withdrawOffer(ida, id);
		expect(await waitingOffers()).toEqual([]);
	});
});

describe('deciding on it', () => {
	it('puts it into the archive once, answers the wishes for it and tells the sender', async () => {
		const wish = { pieceId: 'egmont', part: 'Flöte I', kind: 'missing', status: 'scan' };
		reports.push({ ...wish, id: 'r1' }, { ...wish, id: 'r2', part: 'Flöte II' }, { ...wish, id: 'r3', status: 'done' }, { ...wish, id: 'r4', kind: 'crooked' });
		await upload();
		const id = await firstId();
		expect(await acceptOffer(vera, post({ id }), 'http://app')).toEqual({ offerAccepted: 'Egmont - Flöte I.pdf' });
		const [to, name, content] = intoArchive.mock.calls[0];
		expect([to, name, await content.text()]).toEqual([piece, 'Flöte I', PDF]);
		expect(setStatus.mock.calls.map(([report]) => report)).toEqual(['r1']);
		expect(notify).toHaveBeenLastCalledWith(['ida@example.org'], expect.objectContaining({ title: t.offers.push.acceptedTitle, url: '/stuecke/egmont' }));
		expect(await ownOffers('ida@example.org')).toMatchObject([{ status: 'accepted' }]);

		expect(await acceptOffer(vera, post({ id }), 'http://app')).toMatchObject({ status: 404 });
		expect(intoArchive).toHaveBeenCalledTimes(1);
		await expect(offerFile(ida, id)).rejects.toMatchObject({ status: 404 });
	});

	it('keeps it waiting, PDF and all, when Drive refuses', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await upload();
		const id = await firstId();
		intoArchive.mockRejectedValueOnce(new Error('Drive is down')).mockRejectedValueOnce(new FolderError(409, 'schon da'));
		expect(await acceptOffer(vera, post({ id }), 'http://app')).toMatchObject({ status: 503 });
		expect(await acceptOffer(vera, post({ id }), 'http://app')).toMatchObject({ status: 409, data: { message: 'schon da' } });
		expect(await (await offerFile(vera, id)).text()).toBe(PDF);
		expect(await acceptOffer(vera, post({ id }), 'http://app')).toMatchObject({ offerAccepted: expect.any(String) });
	});

	it('declines it with a reason, and then the part can be uploaded again', async () => {
		await upload();
		expect(await declineOffer(vera, post({ id: await firstId(), note: 'Seite 2 fehlt' }))).toEqual({ offerDeclined: true });
		expect(await ownOffers('ida@example.org')).toMatchObject([{ status: 'declined', note: 'Seite 2 fehlt' }]);
		expect(intoArchive).not.toHaveBeenCalled();
		expect(await upload()).toEqual({ part: 'Flöte I' });
	});
});
