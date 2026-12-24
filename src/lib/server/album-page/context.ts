import { error, fail } from '@sveltejs/kit';
import { ALBUM_TYPES, type AlbumType } from '#lib/album/album.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { albumStorage, albumViewer, resolveAlbum } from '#lib/server/album.ts';
import * as t from '#lib/i18n/texts.ts';

/** What the address names: /fotos/termin/<id>, /fotos/fahrt/<id>, /fotos/album/<id>. */
export interface AlbumParams {
	type: string;
	id: string;
}

export const typeOf = (value: string): AlbumType => {
	if (!ALBUM_TYPES.includes(value as AlbumType)) error(404, t.error.notFound);
	return value as AlbumType;
};

/** The viewer, the storage and the album, for every action; null with the answer when one is missing. */
export async function context(locals: App.Locals, params: AlbumParams) {
	const viewer = await albumViewer(locals);
	if (!viewer) error(403, t.album.membersOnly);
	const storage = await albumStorage();
	if (!storage) return { problem: fail(503, { message: t.album.notSetUp }) };
	const album = await resolveAlbum(typeOf(params.type), params.id, storage.store);
	if (!album) return { problem: fail(404, { message: t.album.problems.gone }) };
	return { viewer, storage, album };
}

/** What a form answers when saving fails; `values` go back into the form. */
export function failed(what: string, cause: unknown, values: Record<string, unknown> = {}) {
	const { status, message } = notSaved(what, cause, t.album.problems.failed);
	return fail(status, { message, ...values });
}
