import { error } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { instrumentPhotoFiles, visibleInstrumentPhoto } from '#lib/server/lending-photos.ts';
import type { RequestHandler } from './$types';

const SIZES = { klein: 'thumb', gross: 'full' } as const;

/**
 * One photo of a lent instrument (#296), "klein" or "gross", for those who look after the
 * instruments and for whoever has it right now. Anything else answers 404, so nobody learns
 * which ids exist.
 */
export const GET: RequestHandler = async ({ params, locals }) => {
	const size = SIZES[params.size as keyof typeof SIZES];
	const photo = size ? await visibleInstrumentPhoto(locals, params.id) : null;
	const file = photo && (await instrumentPhotoFiles()?.get(photo.id, size));
	if (!file) error(404, t.error.notFound);
	return new Response(file.body as BodyInit, {
		headers: {
			'content-type': file.type,
			'cache-control': 'private, max-age=86400',
			'content-security-policy': "default-src 'none'; sandbox",
			'x-content-type-options': 'nosniff',
			'cross-origin-resource-policy': 'same-origin'
		}
	});
};
