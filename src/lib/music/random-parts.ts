import type { OrchestraConfig } from '#lib/config/index.ts';
import { standInParts } from './instrumentation.ts';
import { matchParts, playedParts, type InstrumentChoice } from './my-parts.ts';
import type { Part, PieceDetail } from './types.ts';

/**
 * The random mode ("Zufallsstück"): one part after another from anywhere in the archive, to play
 * at sight. A seed in the address shuffles the archive, so no piece comes twice before all were
 * there, going back finds the piece before, and a reload stays on the same one. Nothing is stored.
 */

const PDF = 'application/pdf';
/** What one person plays from: no score, no recording, nothing without a known instrument. */
const PLAYED: readonly Part['kind'][] = ['stimme', 'solo', 'sammelstimme'];

/** A number for a text that looks random but is always the same (FNV-1a, mixed once more). */
function scatter(text: string): number {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
	hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
	return (hash ^ (hash >>> 16)) >>> 0;
}

/** Shuffled by the seed. A piece added to the archive meanwhile doesn't move the others. */
function shuffled<T extends { id: string }>(items: readonly T[], seed: number): T[] {
	return items
		.map((item) => ({ item, at: scatter(`${seed}:${item.id}`) }))
		.sort((a, b) => a.at - b.at || a.item.id.localeCompare(b.item.id))
		.map(({ item }) => item);
}

/**
 * The part to play of a piece: one for the instruments given (their own, else a shared one, else
 * a stand-in, as on "Meine Noten"), or with `null` any part of the piece. Undefined without one.
 */
function partOf(piece: PieceDetail, choices: InstrumentChoice[] | null, music: OrchestraConfig, seed: number): Part | undefined {
	const parts = playedParts(piece);
	const ready = (part: Part) => part.mimeType === PDF && part.status === 'ok';
	const fitting = choices
		? choices.flatMap((choice) => {
				const { own, shared } = matchParts(parts, choice, music);
				return [own, shared, standInParts(parts, choice, music)].map((some) => some.filter(ready)).find((some) => some.length) ?? [];
			})
		: parts.filter((part) => ready(part) && PLAYED.includes(part.kind) && part.instruments.length > 0);
	return shuffled(fitting, seed)[0];
}

/**
 * The part that comes after `current` (a piece's id), or before it with `step` -1; the first of
 * all without one. Null at either end. Only the pieces on the way are matched, not the archive.
 */
export function randomPart(
	pieces: readonly PieceDetail[],
	{ choices, music, seed, current, step = 1 }: { choices: InstrumentChoice[] | null; music: OrchestraConfig; seed: number; current?: string; step?: 1 | -1 }
): Part | null {
	const order = shuffled(pieces, seed);
	const from = current === undefined ? -1 : order.findIndex((piece) => piece.id === current);
	for (let i = from + step; i >= 0 && i < order.length; i += step) {
		const part = partOf(order[i], choices, music, seed);
		if (part) return part;
	}
	return null;
}
