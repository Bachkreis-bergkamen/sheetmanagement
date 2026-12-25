import { error, json } from '@sveltejs/kit';
import { addTake } from '#lib/server/takes.ts';
import type { RequestHandler } from './$types';

/** A practice recording of the member's own part, for the others who play it (#666, see addTake). */
export const POST: RequestHandler = async ({ locals, request }) => {
	const data = await request.formData().catch(() => null);
	if (!data) error(400);
	return json(await addTake(locals, data), { status: 201 });
};
