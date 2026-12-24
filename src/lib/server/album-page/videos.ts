import { fail } from '@sveltejs/kit';
import { cleanText, clockSeconds, mayRemovePhoto, TITLE_MAX, videoLink, type VideoPiece } from '#lib/album/album.ts';
import * as t from '#lib/i18n/texts.ts';
import { albumPieces } from '#lib/server/album.ts';
import { context, failed, type AlbumParams } from './context.ts';

/**
 * A recording (#408): an unlisted YouTube link, its title, and where the programme's pieces
 * start in it ("start-<pieceId>"). It waits for approval like a photo.
 */
export async function addAlbumVideo(locals: App.Locals, params: AlbumParams, request: Request) {
	const found = await context(locals, params);
	if ('problem' in found) return found.problem;
	const { viewer, storage, album } = found;
	if (!album.open) return fail(400, { message: t.album.problems.notOpen });
	const data = await request.formData();
	const values = Object.fromEntries([...data.entries()].filter(([, value]) => typeof value === 'string').map(([key, value]) => [key, String(value)]));
	const link = videoLink(values.link ?? '');
	if (!link) return fail(400, { message: t.album.problems.badLink, video: values });
	const title = cleanText(values.title, TITLE_MAX);
	if (!title || title.includes('\n')) return fail(400, { message: t.album.problems.videoTitle(TITLE_MAX), video: values });
	const pieces: VideoPiece[] = [];
	for (const piece of await albumPieces(album)) {
		const text = values[`start-${piece.pieceId}`] ?? '';
		const start = clockSeconds(text);
		if (start === null) return fail(400, { message: t.album.problems.badStart(piece.title), video: values });
		if (start !== undefined) pieces.push({ ...piece, ...(start ? { start } : {}) });
	}
	try {
		const video = await storage.store.addVideo({
			album: album.album,
			kind: album.kind,
			albumTitle: album.title,
			day: album.day,
			title,
			youtube: link.youtube,
			...(link.start ? { start: link.start } : {}),
			email: viewer.email,
			name: viewer.name,
			pieces
		});
		if (viewer.approves) await storage.store.approveVideo(video.id, viewer.email);
	} catch (cause) {
		return failed('Saving a recording', cause, { video: values });
	}
	return { videoAdded: true, approved: viewer.approves };
}

/** Takes a recording out of the album; the video on YouTube stays. */
export async function removeAlbumVideo(locals: App.Locals, params: AlbumParams, request: Request) {
	const found = await context(locals, params);
	if ('problem' in found) return found.problem;
	const id = String((await request.formData()).get('id') ?? '');
	const video = await found.storage.store.video(id);
	if (!video || video.album !== found.album.album) return fail(404, { message: t.album.problems.gone });
	if (!mayRemovePhoto(video, found.viewer)) return fail(403, { message: t.album.problems.notYours });
	try {
		await found.storage.store.removeVideo(id);
	} catch (cause) {
		return failed('Removing a recording', cause);
	}
	return { videoRemoved: true };
}
