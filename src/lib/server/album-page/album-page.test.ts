import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { MemoryAlbumStore, MemoryPhotoFiles } from '#lib/server/album-store.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';

/** One album (/fotos/[type]/[id], #483): who may add and remove what, and what happens when the storage fails. */

const state = { store: new MemoryAlbumStore(), files: new MemoryPhotoFiles(), open: true };
const snapshot = { album: 'termin:k1', kind: 'konzert' as const, title: 'Konzert', day: '2026-12-01' };
vi.mock('#lib/server/album.ts', () => ({
	albumViewer: async (locals: { viewer: unknown }) => locals.viewer,
	albumStorage: async () => state,
	resolveAlbum: async (type: string, id: string) => (id === 'k1' ? { ...snapshot, type, id, when: '1. Dezember 2026', open: state.open } : null),
	albumPieces: async () => [{ pieceId: 'p1', title: 'Moldau' }],
	checkUpload: async () => null,
	storageUse: async () => ({ stored: 0, budget: 1 }),
	deletePhoto: async (storage: typeof state, id: string) => {
		await storage.files.remove(id);
		await storage.store.removePhoto(id);
	}
}));

const { addAlbumComment, removeAlbumComment } = await import('./comments.ts');
const { removeAlbumPhoto, uploadPhotos } = await import('./photos.ts');
const { addAlbumVideo, removeAlbumVideo } = await import('./videos.ts');
const { albumPageView } = await import('./view.ts');

const as = (email: string, approves = false) => ({ viewer: { email, name: email.split('@')[0], approves } }) as unknown as App.Locals;
const mia = as('mia@x.org');
const ben = as('ben@x.org');
const vera = as('vera@x.org', true);
const K1 = { type: 'termin', id: 'k1' };
const post = (fields: FormFields = {}) => new Request('http://app/', { method: 'POST', body: formData(fields) });
const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])], 'foto.jpg', { type: 'image/jpeg' });
const upload = (count: number) => post({ photo: Array.from({ length: count }, jpeg), thumb: Array.from({ length: count }, jpeg), size: Array.from({ length: count }, () => '1600,1067') });
const photos = () => state.store.photos({ album: 'termin:k1' });

beforeEach(() => {
	Object.assign(state, { store: new MemoryAlbumStore(), files: new MemoryPhotoFiles(), open: true });
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('uploading photos', () => {
	it('lets them wait for approval, unless the uploader approves photos', async () => {
		expect(await uploadPhotos(mia, K1, upload(2))).toEqual({ uploaded: 2, missed: 0, approved: false });
		expect((await photos()).map((photo) => photo.status)).toEqual(['pending', 'pending']);
		expect(await uploadPhotos(vera, K1, upload(1))).toEqual({ uploaded: 1, missed: 0, approved: true });
	});

	it('says how many are missing when the storage fails partway, and keeps no record without an image', async () => {
		const put = state.files.put.bind(state.files);
		let puts = 0;
		vi.spyOn(state.files, 'put').mockImplementation(async (...args) => {
			// Two images per photo: the second photo's first one fails.
			if (++puts === 3) throw new Error('R2 is down');
			return put(...args);
		});
		expect(await uploadPhotos(mia, K1, upload(3))).toEqual({ uploaded: 1, missed: 2, approved: false });
		expect(await photos()).toHaveLength(1);
	});

	it('fails when not one arrived', async () => {
		vi.spyOn(state.files, 'put').mockRejectedValue(new Error('R2 is down'));
		expect(await uploadPhotos(mia, K1, upload(2))).toMatchObject({ status: 503, data: { message: t.album.problems.failed } });
		expect(await photos()).toEqual([]);
	});

	it('counts a photo that arrived but could not be approved, so it is not sent twice', async () => {
		vi.spyOn(state.store, 'approve').mockRejectedValue(new Error('D1 is down'));
		expect(await uploadPhotos(vera, K1, upload(1))).toEqual({ uploaded: 1, missed: 0, approved: false });
	});

	it('refuses other files, and a date that has not begun', async () => {
		const text = new File(['kein Foto, nur Text'], 'foto.jpg', { type: 'image/jpeg' });
		expect(await uploadPhotos(mia, K1, post({ photo: text, thumb: text, size: '10,10' }))).toMatchObject({ status: 400, data: { message: t.album.problems.badFile } });
		state.open = false;
		expect(await uploadPhotos(mia, K1, upload(1))).toMatchObject({ status: 400, data: { message: t.album.problems.notOpen } });
	});
});

describe('removing', () => {
	it('is for whoever added it and those who approve', async () => {
		await uploadPhotos(mia, K1, upload(2));
		const [first, second] = await photos();
		expect(await removeAlbumPhoto(ben, K1, post({ id: first.id }))).toMatchObject({ status: 403 });
		expect(await removeAlbumPhoto(mia, K1, post({ id: first.id }))).toEqual({ removed: true });
		expect(await removeAlbumPhoto(vera, K1, post({ id: second.id }))).toEqual({ removed: true });
		expect(await removeAlbumPhoto(vera, K1, post({ id: second.id }))).toMatchObject({ status: 404 });
	});

	it('keeps the photo listed while its images could not be deleted, so it can be tried again', async () => {
		await uploadPhotos(mia, K1, upload(1));
		const [photo] = await photos();
		vi.spyOn(state.files, 'remove').mockRejectedValueOnce(new Error('R2 is down'));
		expect(await removeAlbumPhoto(mia, K1, post({ id: photo.id }))).toMatchObject({ status: 503 });
		expect(await removeAlbumPhoto(mia, K1, post({ id: photo.id }))).toEqual({ removed: true });
	});

	it('answers on the form when a comment or recording could not be removed', async () => {
		await addAlbumComment(mia, K1, post({ text: 'Schön war’s' }));
		const [comment] = await state.store.comments('termin:k1');
		expect(await removeAlbumComment(ben, K1, post({ id: comment.id }))).toMatchObject({ status: 403 });
		vi.spyOn(state.store, 'removeComment').mockRejectedValueOnce(new Error('D1 is down'));
		expect(await removeAlbumComment(mia, K1, post({ id: comment.id }))).toMatchObject({ status: 503 });
		expect(await removeAlbumComment(mia, K1, post({ id: comment.id }))).toEqual({ commentRemoved: true });

		await addAlbumVideo(mia, K1, post({ link: 'https://youtu.be/aqz-KE-bpKQ', title: 'Mitschnitt' }));
		const [video] = await state.store.videos();
		vi.spyOn(state.store, 'removeVideo').mockRejectedValueOnce(new Error('D1 is down'));
		expect(await removeAlbumVideo(mia, K1, post({ id: video.id }))).toMatchObject({ status: 503 });
		expect(await removeAlbumVideo(mia, K1, post({ id: video.id }))).toEqual({ videoRemoved: true });
	});
});

describe('recordings', () => {
	it('keep where each piece starts, and give the form back when something is wrong', async () => {
		const fields = { link: 'https://youtu.be/aqz-KE-bpKQ', title: 'Mitschnitt', 'start-p1': '12:30' };
		expect(await addAlbumVideo(vera, K1, post(fields))).toEqual({ videoAdded: true, approved: true });
		expect((await state.store.videos())[0].pieces).toEqual([{ pieceId: 'p1', title: 'Moldau', start: 750 }]);
		expect(await addAlbumVideo(mia, K1, post({ ...fields, 'start-p1': 'Mitte' }))).toMatchObject({ status: 400, data: { video: { title: 'Mitschnitt' } } });
		expect(await addAlbumVideo(mia, K1, post({ ...fields, link: 'https://example.org' }))).toMatchObject({ status: 400, data: { message: t.album.problems.badLink } });
	});
});

describe('the page', () => {
	it('shows a waiting photo only to its uploader and those who approve', async () => {
		await uploadPhotos(mia, K1, upload(1));
		const count = async (locals: App.Locals) => {
			const view = await albumPageView(locals, K1);
			return view.state === 'ready' ? view.photos.length : -1;
		};
		expect([await count(mia), await count(ben), await count(vera)]).toEqual([1, 0, 1]);
	});

	it('is a 404 for an unknown album or kind, and closed to strangers', async () => {
		await expect(albumPageView(mia, { type: 'termin', id: 'weg' })).rejects.toMatchObject({ status: 404 });
		await expect(albumPageView(mia, { type: 'quatsch', id: 'k1' })).rejects.toMatchObject({ status: 404 });
		await expect(albumPageView({ viewer: null } as unknown as App.Locals, K1)).rejects.toMatchObject({ status: 403 });
	});
});
