import { json } from '@sveltejs/kit';
import { mayBeOnImslp, type ImslpFacts } from '#lib/music/imslp.ts';
import { imslpWork } from '#lib/server/imslp.ts';
import type { RequestHandler } from './$types';

/**
 * What IMSLP says about a work (?titel=&komponist=&werkverzeichnis=&genre=&arrangeur=): its
 * catalogue number, average duration and epoch, as proposals for a piece's details. Null when
 * IMSLP has no page that is clearly this work, or can't have one.
 */
export const GET: RequestHandler = async ({ url }) => {
	const text = (name: string) => url.searchParams.get(name)?.trim().slice(0, 200) || undefined;
	const piece = { title: text('titel') ?? '', composer: text('komponist'), catalogue: text('werkverzeichnis'), genre: text('genre'), arranger: text('arrangeur') };
	if (!piece.title || !mayBeOnImslp(piece)) return json(null);
	try {
		const work = await imslpWork(piece);
		return json(work && ({ catalogue: work.catalogue, seconds: work.seconds, style: work.style } satisfies ImslpFacts));
	} catch (cause) {
		console.error('Looking up IMSLP failed:', cause instanceof Error ? cause.message : cause);
		return json(null, { status: 502 });
	}
};
