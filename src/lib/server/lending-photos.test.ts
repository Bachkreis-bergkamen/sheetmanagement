import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { INSTRUMENT_PHOTOS_MAX } from '#lib/lending/photos.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { MemoryPhotoFiles } from './album-store.ts';
import { MemoryLendingStore } from './lending-store.ts';

/** Photos of a lent instrument (#296): who sees them, and that no record stays without its image. */

const state = { store: new MemoryLendingStore(), files: new MemoryPhotoFiles(), budget: 1_000_000 };
vi.mock('./env.ts', () => ({ isDemo: () => false, appEnv: () => ({}) }));
vi.mock('./members.ts', () => ({ today: () => '2026-12-20' }));
vi.mock('./lending.ts', () => ({ LENDING_RIGHT: 'instrumente.verwalten', lendingStore: async () => state.store }));
vi.mock('./album.ts', () => ({ photoFiles: () => state.files, albumStore: async () => ({}), storageUse: async () => ({ stored: await state.store.photoBytes(), budget: state.budget }) }));
const { addInstrumentPhotos, removeInstrumentPhoto, visibleInstrumentPhoto } = await import('./lending-photos.ts');

const as = (email: string, rights: string[] = []) => ({ access: { user: { email, name: email }, rights: new Set(rights) } }) as unknown as App.Locals;
const vera = as('vera@example.org', ['instrumente.verwalten']);
const post = (fields: FormFields) => new Request('http://app/', { method: 'POST', body: formData(fields) });
const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])], 'foto.jpg', { type: 'image/jpeg' });
const upload = (count: number, more: FormFields = {}) =>
	post({ photo: Array.from({ length: count }, jpeg), thumb: Array.from({ length: count }, jpeg), size: Array.from({ length: count }, () => '1600,1200'), ...more });
let violin: string;

beforeEach(async () => {
	Object.assign(state, { store: new MemoryLendingStore(), files: new MemoryPhotoFiles(), budget: 1_000_000 });
	violin = (await state.store.addInstrument({ kind: 'Violine', status: 'available' })).id;
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('adding photos', () => {
	it('keeps them with their day and note', async () => {
		expect(await addInstrumentPhotos(vera, violin, upload(2, { day: '2026-12-01', note: 'Vor der Ausgabe' }))).toEqual({ photosSaved: 2, photosMissed: 0 });
		const [photo] = await state.store.photos(violin);
		expect(photo).toMatchObject({ day: '2026-12-01', note: 'Vor der Ausgabe', width: 1600, by: 'vera@example.org' });
		expect((await state.files.get(photo!.id, 'thumb'))?.type).toBe('image/jpeg');
	});

	it('refuses what is no picture, a day to come, too many and a full storage', async () => {
		const text = new File(['<svg onload=alert(1)>'], 'foto.jpg', { type: 'image/jpeg' });
		expect(await addInstrumentPhotos(vera, violin, post({ photo: [text], thumb: [text], size: ['10,10'] }))).toMatchObject({ status: 400, data: { photoMessage: t.album.problems.badFile } });
		expect(await addInstrumentPhotos(vera, violin, upload(1, { day: '2026-12-21' }))).toMatchObject({ status: 400 });
		state.budget = 10;
		expect(await addInstrumentPhotos(vera, violin, upload(1))).toMatchObject({ status: 507 });
		state.budget = 1_000_000;
		for (let i = 0; i < INSTRUMENT_PHOTOS_MAX; i++) await state.store.addPhoto({ instrumentId: violin, day: '2026-01-01', width: 1, height: 1, bytes: 1, by: 'x' });
		expect(await addInstrumentPhotos(vera, violin, upload(1))).toMatchObject({ status: 400, data: { photoMessage: t.lending.photos.tooMany(INSTRUMENT_PHOTOS_MAX) } });
	});

	it('says how many are missing when the storage fails partway, and keeps no record without an image', async () => {
		const put = state.files.put.bind(state.files);
		let puts = 0;
		vi.spyOn(state.files, 'put').mockImplementation(async (...args) => {
			if (++puts === 3) throw new Error('R2 is down');
			return put(...args);
		});
		expect(await addInstrumentPhotos(vera, violin, upload(3))).toEqual({ photosSaved: 1, photosMissed: 2 });
		expect(await state.store.photos(violin)).toHaveLength(1);
	});
});

describe('seeing and removing one', () => {
	it('shows it to the keepers and to whoever has the instrument right now', async () => {
		await addInstrumentPhotos(vera, violin, upload(1));
		const { id } = (await state.store.photos(violin))[0]!;
		const loan = await state.store.lend({ instrumentId: violin, email: 'mia@example.org', name: 'Mia', from: '2026-12-01', by: 'vera@example.org' });
		const seen = async (locals: App.Locals) => !!(await visibleInstrumentPhoto(locals, id));
		expect(await seen(vera)).toBe(true);
		expect(await seen(as('Mia@example.org'))).toBe(true);
		expect(await seen(as('ole@example.org'))).toBe(false);
		expect(await seen({ access: { user: null, rights: new Set() } } as unknown as App.Locals)).toBe(false);
		await state.store.giveBack(loan!.id, '2026-12-19');
		expect(await seen(as('mia@example.org'))).toBe(false);
	});

	it("removes it with its images, but not through another instrument's page", async () => {
		await addInstrumentPhotos(vera, violin, upload(1));
		const { id } = (await state.store.photos(violin))[0]!;
		expect(await removeInstrumentPhoto('andere', post({ photo: id }))).toMatchObject({ status: 404 });
		expect(await removeInstrumentPhoto(violin, post({ photo: id }))).toEqual({ photoRemoved: true });
		expect(await state.store.photo(id)).toBeNull();
		expect(await state.files.get(id, 'full')).toBeNull();
	});
});
