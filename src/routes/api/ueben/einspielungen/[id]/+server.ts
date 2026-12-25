import { playTake, removeTake } from '#lib/server/takes.ts';
import type { RequestHandler } from './$types';

/** The sound of one practice recording (#666), for those who play the part. */
export const GET: RequestHandler = ({ locals, params, request }) => playTake(locals, params.id, request.headers.get('range'));

/** Its player takes it back, or someone who looks after the archive takes it away. */
export const DELETE: RequestHandler = async ({ locals, params }) => {
	await removeTake(locals, params.id);
	return new Response(null, { status: 204 });
};
