import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { MemoryAlbumStore } from '#lib/server/album-store.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';

const state = { store: new MemoryAlbumStore() };
vi.mock('#lib/server/album.ts', () => ({ albumStorage: async () => state }));
const { actions } = await import('./+page.server.ts');

const approve = (fields: FormFields) =>
	actions.approve({ request: new Request('http://app/', { method: 'POST', body: formData(fields) }), locals: { access: { user: { email: 'vera@x.org' } } } } as unknown as Parameters<typeof actions.approve>[0]);
const add = (credit?: string) =>
	state.store.addPhoto({ album: 'termin:k1', kind: 'konzert', title: 'Konzert', day: '2026-12-01', email: 'mia@x.org', name: 'Mia', width: 3, height: 2, type: 'image/jpeg', bytes: 1, ...(credit ? { credit } : {}) });

beforeEach(() => void (state.store = new MemoryAlbumStore()));

describe('approving a photo for the website', () => {
	it('needs to know who took it', async () => {
		const { id } = await add();
		expect(await approve({ id, public: '1', credit: ' ' })).toMatchObject({ status: 400, data: { message: t.album.problems.creditMissing } });
		expect((await state.store.photo(id))?.status).toBe('pending');
		expect(await approve({ id, public: '1', credit: 'Jan Foto' })).toEqual({ approved: true });
		expect(await state.store.photo(id)).toMatchObject({ public: true, credit: 'Jan Foto' });
	});

	it('keeps the name given on upload, and asks for none within the album', async () => {
		const named = await add('Mia');
		expect(await approve({ id: named.id, public: '1' })).toEqual({ approved: true });
		expect((await state.store.photo(named.id))?.credit).toBe('Mia');
		expect(await approve({ id: (await add()).id, credit: '' })).toEqual({ approved: true });
	});
});
