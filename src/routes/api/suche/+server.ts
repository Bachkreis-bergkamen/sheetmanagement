import { error } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { getLibrary } from '#lib/server/library.ts';
import { pieceFindables } from '#lib/server/piece-search.ts';
import { getPieceNotes } from '#lib/server/repertoire.ts';
import { searchFeatures } from '#lib/server/search-features.ts';
import { searchText } from '#lib/music/text.ts';
import { composerLine } from '#lib/repertoire/contents.ts';
import type { RequestHandler } from './$types';

/**
 * What the quick search (Ctrl+K) looks through: every piece (with its parts and notes, as the
 * archive searches them), every concert and what the app can do, small enough
 * to send once and search in the browser while typing.
 */
export const GET: RequestHandler = async ({ locals }) => {
	if (locals.auth === 'on' && !locals.access.member) error(401, t.messages.signInFirst);
	const [library, pieceNotes, features] = await Promise.all([getLibrary(), getPieceNotes(), searchFeatures(locals)]);
	// Parts and notes too, so it finds the same pieces as the archive's list ("Bariton", "Goldfinger").
	const findables = pieceFindables(library, pieceNotes);
	return Response.json(
		{
			pieces: library.pieces.map((piece) => ({
				id: piece.id,
				title: piece.title,
				// A medley's composers shortened: "Bizet, Offenbach und mehr".
				composer: composerLine(piece.composer),
				search: piece.search,
				instruments: findables.get(piece.id)?.instruments ?? [],
				songs: findables.get(piece.id)?.songs ?? [],
				notes: findables.get(piece.id)?.notes ?? []
			})),
			concerts: library.concerts.map((concert) => ({
				id: concert.id,
				title: concert.title,
				when: concert.label?.long ?? concert.dateText ?? '',
				dateKey: concert.dateKey,
				search: searchText(concert.title, concert.location, concert.label?.year)
			})),
			features,
			pageWords: t.finder.pages,
			today: library.today
		},
		// Per person and short: the archive changes when someone edits the sheet.
		{ headers: { 'cache-control': 'private, max-age=300' } }
	);
};
