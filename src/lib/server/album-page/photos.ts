import { fail } from '@sveltejs/kit';
import {
	albumKey,
	CAPTION_MAX,
	cleanText,
	CREDIT_MAX,
	formatBytes,
	mayRemovePhoto,
	PENDING_PER_MEMBER,
	PHOTOS_PER_DAY,
	PHOTOS_PER_UPLOAD
} from '#lib/album/album.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { checkUpload, deletePhoto, storageUse } from '#lib/server/album.ts';
import { imageProblem, readImages } from '#lib/server/image-upload.ts';
import { context, failed, type AlbumParams } from './context.ts';

/**
 * Photos the browser made smaller (resize.ts, read by image-upload.ts). They wait for approval,
 * unless the one uploading approves photos themself.
 */
export async function uploadPhotos(locals: App.Locals, params: AlbumParams, request: Request) {
	const found = await context(locals, params);
	if ('problem' in found) return found.problem;
	const { viewer, storage, album } = found;
	if (!album.open) return fail(400, { message: t.album.problems.notOpen });
	const data = await request.formData();
	const read = await readImages(data, PHOTOS_PER_UPLOAD);
	if ('problem' in read) return fail(400, { message: imageProblem(read.problem, PHOTOS_PER_UPLOAD) });
	const { images: photos, bytes } = read;
	const captionText = String(data.get('caption') ?? '').trim();
	const caption = captionText ? cleanText(captionText, CAPTION_MAX) : undefined;
	if (caption === null) return fail(400, { message: t.album.problems.caption(CAPTION_MAX) });
	const creditText = String(data.get('credit') ?? '').trim();
	const credit = creditText ? cleanText(creditText, CREDIT_MAX) : undefined;
	if (credit === null) return fail(400, { message: t.album.problems.credit(CREDIT_MAX) });

	// R2 stays in its free tier (#408): the storage budget, and how much one person may add.
	const refusal = await checkUpload(storage.store, viewer, { count: photos.length, bytes });
	if (refusal === 'full') return fail(507, { message: t.album.problems.full(formatBytes((await storageUse(storage.store)).budget, config.locale)) });
	if (refusal === 'daily') return fail(429, { message: t.album.problems.daily(PHOTOS_PER_DAY) });
	if (refusal === 'waiting') return fail(429, { message: t.album.problems.waiting(PENDING_PER_MEMBER) });

	let saved = 0;
	let approved = viewer.approves;
	try {
		for (const photo of photos) {
			const record = await storage.store.addPhoto({
				album: album.album,
				kind: album.kind,
				title: album.title,
				day: album.day,
				email: viewer.email,
				name: viewer.name,
				width: photo.width,
				height: photo.height,
				type: photo.fullType,
				bytes: photo.full.length + photo.thumb.length,
				...(caption ? { caption } : {}),
				...(credit ? { credit } : {})
			});
			try {
				await storage.files.put(record.id, 'full', photo.full, photo.fullType);
				await storage.files.put(record.id, 'thumb', photo.thumb, photo.thumbType);
			} catch (cause) {
				// No record without its image.
				await storage.files.remove(record.id).catch(() => {});
				await storage.store.removePhoto(record.id).catch(() => {});
				throw cause;
			}
			saved++;
			// It's in the album either way: without this it only waits for approval like others' photos.
			if (viewer.approves) {
				await storage.store.approve(record.id, false, viewer.email).catch((cause) => {
					console.error('Approving an uploaded photo failed:', cause);
					approved = false;
				});
			}
		}
	} catch (cause) {
		if (!saved) return failed('Uploading photos', cause);
		console.error(`Uploading photos stopped after ${saved} of ${photos.length}:`, cause);
	}
	// In the order they were sent, so the page knows which ones are left to send again.
	return { uploaded: saved, missed: photos.length - saved, approved };
}

/** Takes a photo out of the album, with its images: one's own, or any for those who approve. */
export async function removeAlbumPhoto(locals: App.Locals, params: AlbumParams, request: Request) {
	const found = await context(locals, params);
	if ('problem' in found) return found.problem;
	const id = String((await request.formData()).get('id') ?? '');
	const photo = await found.storage.store.photo(id);
	if (!photo || photo.album !== albumKey(found.album.type, found.album.id)) return fail(404, { message: t.album.problems.gone });
	if (!mayRemovePhoto(photo, found.viewer)) return fail(403, { message: t.album.problems.notYours });
	try {
		await deletePhoto(found.storage, id);
	} catch (cause) {
		return failed('Removing a photo', cause);
	}
	return { removed: true };
}
