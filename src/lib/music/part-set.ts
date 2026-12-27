/**
 * A full set of parts to print for a programme (#195): how many copies of each part, from who
 * plays what. One copy per player; strings share a desk, so one per two; the score once. An
 * orchestra can set the players per copy for each instrument on /einstellungen (#251).
 */

import type { OrchestraConfig } from '#lib/config/index.ts';
import { forOrchestra } from './flex-tables.ts';
import { matchParts, playsOwnVoice, type InstrumentChoice } from './my-parts.ts';
import type { Part, PartStatus } from './types.ts';

export interface SetPart {
	id: string;
	label: string;
	status: PartStatus;
	pdf: boolean;
	/** Players reading from this part. */
	players: number;
	/** Suggested copies; the librarian can change them before printing. */
	copies: number;
}

/**
 * Players per copy: as set for the part's instrument (#251), else two at a string desk and one
 * everywhere else. A part for several instruments goes by the first one that has a setting.
 */
function perCopy(part: Part, config: OrchestraConfig): number {
	for (const name of part.instruments) {
		const set = config.instruments.find((instrument) => instrument.name === name)?.perCopy;
		if (set) return set;
	}
	return part.family === 'streicher' ? 2 : 1;
}

/** One person's instrument, with the orchestras they play in. */
export type SetPlayer = InstrumentChoice & { orchestras?: string[] };

/**
 * The parts of one piece with players and copies. Each entry of `players` is one person's
 * instrument ("Geige II", "Klarinette"). Someone without a number whose instrument has several
 * parts (a "Geige" for Geige I and II) is counted for one of them, taking turns, so the
 * players spread over the parts instead of counting twice. Without an own part, the shared
 * part they read from ("C-Stimmen") counts them. An optional part ("ad lib.") is printed only
 * when the librarian asks for copies. `playing` is whose piece it is ("EO, A"), for the voices of a flexible arrangement.
 */
export function partSet(parts: Part[], players: SetPlayer[], config: OrchestraConfig, playing?: string): SetPart[] {
	const counts = new Map<string, number>();
	const turns = new Map<string, number>();
	for (const choice of players) {
		const match = matchParts(parts, choice, forOrchestra(config, playing, choice.orchestras));
		// A stand-in ("Violine 3 für Bratsche") isn't one more violin part to share out (#457).
		const regular = match.own.filter((part) => playsOwnVoice(part, choice));
		const own = regular.length ? regular : match.own;
		const reads = own.length ? own : match.shared;
		if (!reads.length) continue;
		const key = reads.map((part) => part.id).join(',');
		const turn = turns.get(key) ?? 0;
		turns.set(key, turn + 1);
		const part = reads[turn % reads.length];
		counts.set(part.id, (counts.get(part.id) ?? 0) + 1);
	}
	return [...parts]
		.sort((a, b) => a.order - b.order)
		.map((part) => {
			const count = counts.get(part.id) ?? 0;
			return {
				id: part.id,
				label: part.label,
				status: part.status,
				pdf: part.mimeType === 'application/pdf',
				players: count,
				copies: part.status !== 'ok' || part.optional ? 0 : part.kind === 'partitur' ? 1 : Math.ceil(count / perCopy(part, config))
			};
		});
}
