import { saveFollow } from '#lib/server/follow.ts';
import type { RequestHandler } from './$types';

/** The lines of a part as tapped along to a recording, from the practice viewer, for everyone who plays it (see saveFollow). */
export const PUT: RequestHandler = async ({ locals, request }) => {
	await saveFollow(locals, await request.json().catch(() => null));
	return new Response(null, { status: 204 });
};
