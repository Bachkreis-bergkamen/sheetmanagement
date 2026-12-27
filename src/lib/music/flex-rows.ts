import type { FlexVoice } from './part-name.ts';

/**
 * A flexible arrangement as the piece page lists it: Stimme 1 to 5 one below the other, for the key
 * chosen above them. Not every voice is there in every key, so a row can say where to find it.
 */

/** Without a key in its name, a voice is written as it sounds. */
export const CONCERT_KEY = 'C';

export const flexKey = (flex: FlexVoice) => flex.key ?? CONCERT_KEY;

export interface FlexRow<T> {
	number: number;
	/** The voice's files in the chosen key, or in every key with none chosen. */
	parts: T[];
	/** It has no file in the chosen key: the keys it is there in. */
	elsewhere: string[];
}

type Flexible = { flex?: FlexVoice };

/** The keys a piece's numbered voices are there in: B, C, Es, F. */
export const flexKeys = (parts: Flexible[]): string[] =>
	[...new Set(parts.flatMap((part) => (part.flex ? [flexKey(part.flex)] : [])))].sort((a, b) => a.localeCompare(b));

/** A row per voice in this key. A file for two voices ("Stimme 4 & 5") stands in the first one's row. */
export function flexRows<T extends Flexible>(parts: T[], key?: string): FlexRow<T>[] {
	const files = parts.filter((part) => part.flex);
	const shown = files.filter((part) => !key || flexKey(part.flex!) === key);
	const numbers = [...new Set(files.flatMap((part) => part.flex!.numbers))].sort((a, b) => a - b);
	return numbers.flatMap((number) => {
		const covering = shown.filter((part) => part.flex!.numbers.includes(number));
		const own = covering.filter((part) => Math.min(...part.flex!.numbers) === number);
		if (covering.length && !own.length) return [];
		const elsewhere = covering.length ? [] : flexKeys(files.filter((part) => part.flex!.numbers.includes(number)));
		return [{ number, parts: own, elsewhere }];
	});
}
