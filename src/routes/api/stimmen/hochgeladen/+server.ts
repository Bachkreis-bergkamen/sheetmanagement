import { json } from '@sveltejs/kit';
import { addOffer } from '#lib/server/offers.ts';
import type { RequestHandler } from './$types';

/** A part the archive lacks, as a PDF from a member (see addOffer): it waits on /meldungen for a look. */
export const POST: RequestHandler = async ({ locals, url, request }) => json(await addOffer(locals, url, request), { status: 201 });
