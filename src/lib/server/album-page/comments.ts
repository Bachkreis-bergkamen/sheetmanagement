import { fail } from '@sveltejs/kit';
import { cleanText, COMMENT_MAX, mayRemoveComment } from '#lib/album/album.ts';
import * as t from '#lib/i18n/texts.ts';
import { context, failed, type AlbumParams } from './context.ts';

/** What a member says about the date. */
export async function addAlbumComment(locals: App.Locals, params: AlbumParams, request: Request) {
	const found = await context(locals, params);
	if ('problem' in found) return found.problem;
	const data = await request.formData();
	const text = cleanText(data.get('text'), COMMENT_MAX);
	if (!text) return fail(400, { message: t.album.problems.comment(COMMENT_MAX), text: String(data.get('text') ?? '') });
	try {
		await found.storage.store.addComment({ album: found.album.album, email: found.viewer.email, name: found.viewer.name, text });
	} catch (cause) {
		return failed('Saving a comment', cause, { text });
	}
	return { commented: true };
}

/** Takes a comment away: one's own, or any for those who approve. */
export async function removeAlbumComment(locals: App.Locals, params: AlbumParams, request: Request) {
	const found = await context(locals, params);
	if ('problem' in found) return found.problem;
	const id = String((await request.formData()).get('id') ?? '');
	const comment = await found.storage.store.comment(id);
	if (!comment || comment.album !== found.album.album) return fail(404, { message: t.album.problems.gone });
	if (!mayRemoveComment(comment, found.viewer)) return fail(403, { message: t.album.problems.notYours });
	try {
		await found.storage.store.removeComment(id);
	} catch (cause) {
		return failed('Removing a comment', cause);
	}
	return { commentRemoved: true };
}
