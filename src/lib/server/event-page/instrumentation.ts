import { countingMembers } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { coverage, parseInstruments, playedParts, programInstruments } from '#lib/music/my-parts.ts';
import type { Library, ProgramItem } from '#lib/server/library.ts';
import { getAccessList, getMusicConfig } from '#lib/server/repertoire.ts';

/**
 * Pieces × instruments for the programme, so missing parts are found before the first
 * rehearsal. Columns: every instrument with a part in the programme, plus the ones
 * members play (from "Mitglieder"), which the page can filter down to. Only active members
 * of the concert's orchestra count.
 */
export async function programInstrumentation(items: ProgramItem[], library: Library, orchestra: string | undefined) {
	const rows = items.map((item) => {
		const piece = item.pieceId ? library.piecesById.get(item.pieceId) : undefined;
		return { item, parts: piece?.detail ? playedParts(piece.detail, item.movements, item.sections) : [] };
	});
	const withMusic = rows.filter((row) => row.parts.length);
	if (!withMusic.length) return null;

	const [access, music] = await Promise.all([getAccessList(), getMusicConfig()]);
	const played = new Set(
		countingMembers(access?.members ?? [], orchestra, library.today).flatMap((member) => parseInstruments(member.instrument ?? '', config).map((choice) => choice.instrument))
	);
	const needed = new Set(programInstruments(withMusic.map((row) => row.parts), music));
	const instruments = config.instruments
		.filter((instrument) => needed.has(instrument.name) || (played.has(instrument.name) && instrument.family !== 'partitur'))
		.map((instrument) => instrument.name);
	return {
		instruments: instruments.map((name) => ({ name, played: played.has(name) })),
		rows: rows.map(({ item, parts }) => ({
			title: item.title,
			pieceId: item.pieceId,
			hasMusic: parts.length > 0,
			cells: instruments.map((name) => (parts.length ? coverage(parts, name, music) : ('none' as const)))
		}))
	};
}
