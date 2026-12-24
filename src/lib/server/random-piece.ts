import type { OrchestraConfig } from '#lib/config/index.ts';
import type { Catalog } from '#lib/music/catalog.ts';
import { parseInstruments } from '#lib/music/my-parts.ts';
import { randomPart } from '#lib/music/random-parts.ts';
import { newSeed, randomHref, randomStart, readRandom } from '#lib/practice/random-address.ts';

/** The random mode's way on from the part shown, for the practice viewer. */
export interface RandomSteps {
	/** Any instrument's parts, not only the member's own. */
	all: boolean;
	/** The member has an instrument, so they can choose between their own parts and all. */
	canChoose: boolean;
	/** The next part; once all were there, a new shuffle. */
	next: string;
	previous: string | null;
}

/** The first part of a new shuffle; null when there is none to play. Without an instrument, from all parts. */
export function firstRandom(catalog: Catalog, instrument: string, music: OrchestraConfig, wantsAll: boolean): string | null {
	const choices = parseInstruments(instrument, music);
	const all = wantsAll || !choices.length;
	const seed = newSeed();
	const part = randomPart(catalog.pieces, { choices: all ? null : choices, music, seed });
	return part && randomHref(part.id, seed, all);
}

/** Read from the address of the part shown ("?zufall=123&alle"); null outside the random mode. */
export function randomSteps(catalog: Catalog, instrument: string, music: OrchestraConfig, pieceId: string, search: URLSearchParams): RandomSteps | null {
	const asked = readRandom(search);
	if (!asked) return null;
	const { seed } = asked;
	const choices = parseInstruments(instrument, music);
	const all = asked.all || !choices.length;
	const to = (step: 1 | -1) => {
		const part = randomPart(catalog.pieces, { choices: all ? null : choices, music, seed, current: pieceId, step });
		return part && randomHref(part.id, seed, all);
	};
	return { all, canChoose: choices.length > 0, next: to(1) ?? randomStart(all), previous: to(-1) };
}
