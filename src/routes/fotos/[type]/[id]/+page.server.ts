import { addAlbumComment, removeAlbumComment } from '#lib/server/album-page/comments.ts';
import { removeAlbumPhoto, uploadPhotos } from '#lib/server/album-page/photos.ts';
import { addAlbumVideo, removeAlbumVideo } from '#lib/server/album-page/videos.ts';
import { albumPageView } from '#lib/server/album-page/view.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => albumPageView(locals, params);

export const actions: Actions = {
	upload: ({ locals, params, request }) => uploadPhotos(locals, params, request),
	removePhoto: ({ locals, params, request }) => removeAlbumPhoto(locals, params, request),
	addVideo: ({ locals, params, request }) => addAlbumVideo(locals, params, request),
	removeVideo: ({ locals, params, request }) => removeAlbumVideo(locals, params, request),
	comment: ({ locals, params, request }) => addAlbumComment(locals, params, request),
	removeComment: ({ locals, params, request }) => removeAlbumComment(locals, params, request)
};
