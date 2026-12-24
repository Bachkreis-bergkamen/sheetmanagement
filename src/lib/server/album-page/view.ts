import { error } from '@sveltejs/kit';
import { mayRemoveComment, mayRemovePhoto, visiblePhotos } from '#lib/album/album.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { albumPieces, albumStorage, albumViewer, resolveAlbum } from '#lib/server/album.ts';
import { typeOf, type AlbumParams } from './context.ts';

const stamp = (iso: string) => new Intl.DateTimeFormat(config.locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: config.timeZone }).format(new Date(iso));

/** One album (#66): its photos, adding more once the date has begun, and what members say about it. */
export async function albumPageView(locals: App.Locals, params: AlbumParams) {
	const type = typeOf(params.type);
	const viewer = await albumViewer(locals);
	if (!viewer) error(403, t.album.membersOnly);
	const storage = await albumStorage();
	if (!storage) return { state: 'not-set-up' as const };
	const album = await resolveAlbum(type, params.id, storage.store);
	if (!album) error(404, t.error.notFound);
	const [photos, videos, comments, pieces] = await Promise.all([
		storage.store.photos({ album: album.album }),
		storage.store.videos({ album: album.album }),
		storage.store.comments(album.album),
		album.open ? albumPieces(album) : []
	]);
	return {
		state: 'ready' as const,
		album: { type, title: album.title, kind: album.kind, when: album.when, open: album.open, back: album.back },
		approves: viewer.approves,
		photos: visiblePhotos(photos, viewer).map((photo) => ({
			id: photo.id,
			caption: photo.caption,
			credit: photo.credit,
			width: photo.width,
			height: photo.height,
			by: photo.name,
			pending: photo.status === 'pending',
			public: photo.public,
			mayRemove: mayRemovePhoto(photo, viewer)
		})),
		// Recordings (#408): unlisted YouTube videos, with the programme's pieces to mark in them.
		videos: visiblePhotos(videos, viewer).map((video) => ({
			id: video.id,
			youtube: video.youtube,
			start: video.start,
			title: video.title,
			by: video.name,
			pending: video.status === 'pending',
			pieces: video.pieces,
			mayRemove: mayRemovePhoto(video, viewer)
		})),
		pieces,
		comments: comments.map((comment) => ({ id: comment.id, name: comment.name, text: comment.text, when: stamp(comment.createdAt), mayRemove: mayRemoveComment(comment, viewer) }))
	};
}
