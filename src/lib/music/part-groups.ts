import type { InstrumentFamily } from '#lib/config/types.ts';
import type { PartKind } from './types.ts';

/** The order of the heads in a piece's list of parts: score and solos first, then the families. */
const GROUP_ORDER = ['featured', 'holz', 'blech', 'schlagwerk', 'tasten', 'gesang', 'sonstige', 'streicher', 'other'] as const;
export type PartGroup = (typeof GROUP_ORDER)[number];

type Grouped = { kind: PartKind; family?: InstrumentFamily };

export function groupOf(part: Grouped): PartGroup {
	if (part.kind === 'partitur' || part.kind === 'solo') return 'featured';
	if (part.kind === 'audio' || part.kind === 'sonstiges' || !part.family || part.family === 'partitur') return 'other';
	return part.family;
}

/** The parts under their heads, in that order; a head without parts is left out. */
export const groupParts = <T extends Grouped>(parts: T[]): { key: PartGroup; parts: T[] }[] =>
	GROUP_ORDER.map((key) => ({ key, parts: parts.filter((part) => groupOf(part) === key) })).filter((group) => group.parts.length > 0);
