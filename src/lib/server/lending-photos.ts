import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { formatBytes, storageBudget } from '#lib/album/album.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { INSTRUMENT_PHOTOS_MAX, INSTRUMENT_PHOTOS_PER_UPLOAD, photoFromForm, type InstrumentPhoto } from '#lib/lending/photos.ts';
import { albumStore, photoFiles, storageUse } from './album.ts';
import { MemoryPhotoFiles, type PhotoFiles } from './album-store.ts';
import { appEnv, isDemo } from './env.ts';
import { imageProblem, readImages } from './image-upload.ts';
import { LENDING_RIGHT, lendingStore } from './lending.ts';
import { today } from './members.ts';

/**
 * Photos of a lent instrument's condition (#296). The records are with the instruments in D1, the
 * images with the album's in R2; without R2 the page simply doesn't offer them. Those who look
 * after the instruments add and remove them, and whoever has the instrument sees them too.
 */

let demo = new MemoryPhotoFiles();

export const instrumentPhotoFiles = (): PhotoFiles | null => (isDemo() ? demo : photoFiles());

/** The demo starts without photos; its records go with resetDemoLending. */
export function resetDemoInstrumentPhotos() {
	demo = new MemoryPhotoFiles();
}

/** Adds the photos the browser made smaller, all with the same day and note. */
export async function addInstrumentPhotos(locals: App.Locals, instrumentId: string, request: Request) {
	const [store, files] = [await lendingStore(), instrumentPhotoFiles()];
	if (!store || !files) return fail(503, { photoMessage: t.lending.photos.notSetUp });
	if (!(await store.instrument(instrumentId))) return fail(404, { photoMessage: t.lending.gone });
	const data = await request.formData();
	const details = photoFromForm(data, today());
	if ('problem' in details) return fail(400, { photoMessage: t.lending.problems['bad-date'] });
	const read = await readImages(data, INSTRUMENT_PHOTOS_PER_UPLOAD);
	if ('problem' in read) return fail(400, { photoMessage: imageProblem(read.problem, INSTRUMENT_PHOTOS_PER_UPLOAD) });

	let saved = 0;
	try {
		if ((await store.photos(instrumentId)).length + read.images.length > INSTRUMENT_PHOTOS_MAX) return fail(400, { photoMessage: t.lending.photos.tooMany(INSTRUMENT_PHOTOS_MAX) });
		const { stored, budget } = await usedStorage();
		if (stored + read.bytes > budget) return fail(507, { photoMessage: t.album.problems.full(formatBytes(budget, config.locale)) });

		const by = normalizeEmail(locals.access.user?.email ?? '');
		for (const image of read.images) {
			const photo = await store.addPhoto({ ...details, instrumentId, width: image.width, height: image.height, bytes: image.full.length + image.thumb.length, by });
			try {
				await files.put(photo.id, 'full', image.full, image.fullType);
				await files.put(photo.id, 'thumb', image.thumb, image.thumbType);
			} catch (cause) {
				// No record without its image.
				await files.remove(photo.id).catch(() => {});
				await store.removePhoto(photo.id);
				throw cause;
			}
			saved++;
		}
	} catch (cause) {
		console.error(`Adding photos of an instrument stopped after ${saved} of ${read.images.length}:`, cause);
		if (!saved) return fail(503, { photoMessage: t.lending.failed });
	}
	// In the order they were sent, so the page knows which ones are left to send again.
	return { photosSaved: saved, photosMissed: read.images.length - saved };
}

/** Takes one away. The image goes first: should that fail, the photo is still listed and can be removed again. */
export async function removeInstrumentPhoto(instrumentId: string, request: Request) {
	const [store, files] = [await lendingStore(), instrumentPhotoFiles()];
	if (!store || !files) return fail(503, { photoMessage: t.lending.photos.notSetUp });
	const id = String((await request.formData()).get('photo') ?? '');
	try {
		const photo = await store.photo(id);
		if (photo?.instrumentId !== instrumentId) return fail(404, { photoMessage: t.lending.photos.gone });
		await files.remove(id);
		await store.removePhoto(id);
	} catch (cause) {
		console.error('Removing a photo of an instrument failed:', cause);
		return fail(503, { photoMessage: t.lending.failed });
	}
	return { photoRemoved: true };
}

/** A photo for the one asking: whoever looks after the instruments, or has this one right now; else null. */
export async function visibleInstrumentPhoto(locals: App.Locals, id: string): Promise<InstrumentPhoto | null> {
	const user = locals.access.user;
	const store = await lendingStore();
	const photo = user ? await store?.photo(id) : null;
	if (!store || !user || !photo) return null;
	if (locals.access.rights.has(LENDING_RIGHT)) return photo;
	const loans = await store.loansOf(normalizeEmail(user.email));
	return loans.some((loan) => loan.instrumentId === photo.instrumentId && !loan.returned) ? photo : null;
}

/** The storage shared with the album (#408); without the album, only these photos count. */
async function usedStorage(): Promise<{ stored: number; budget: number }> {
	const album = await albumStore();
	return album ? storageUse(album) : { stored: (await (await lendingStore())?.photoBytes()) ?? 0, budget: storageBudget(isDemo() ? undefined : appEnv().PHOTOS_MAX_GB) };
}
