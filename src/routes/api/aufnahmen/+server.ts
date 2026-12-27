import { error, json } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { findRecordings, youtubeEnabled, YoutubeSpentError } from '#lib/server/youtube.ts';
import type { RequestHandler } from './$types';

/** Recordings of a piece on YouTube (?titel=&komponist=&arrangeur=), best first. 429 once today's searches are used up. */
export const GET: RequestHandler = async ({ url }) => {
	if (!youtubeEnabled()) error(404, t.messages.noVideoLength);
	const text = (name: string) => url.searchParams.get(name)?.trim().slice(0, 200) || undefined;
	const title = text('titel');
	if (!title) return json([]);
	try {
		return json(await findRecordings({ title, composer: text('komponist'), arranger: text('arrangeur') }));
	} catch (cause) {
		if (cause instanceof YoutubeSpentError) error(429, t.suggest.youtubeSpent);
		console.error('Searching YouTube failed:', cause instanceof Error ? cause.message : cause);
		error(502, t.messages.youtubeUnavailable);
	}
};
