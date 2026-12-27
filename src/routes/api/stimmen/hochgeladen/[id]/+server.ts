import { offerFile, withdrawOffer } from '#lib/server/offers.ts';
import type { RequestHandler } from './$types';

/** The waiting PDF, for its sender and those who confirm it. */
export const GET: RequestHandler = ({ locals, params }) => offerFile(locals, params.id);

/** Its sender takes it back. */
export const DELETE: RequestHandler = async ({ locals, params }) => {
	await withdrawOffer(locals, params.id);
	return new Response(null, { status: 204 });
};
