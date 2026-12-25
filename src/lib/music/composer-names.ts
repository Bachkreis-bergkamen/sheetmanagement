import { KNOWN_COMPOSERS, knownByName, surnameOf } from './known-composers.ts';
import { bare, distance, searchText } from './text.ts';

/** Which spellings mean the same composer (#638), and which one the archive should use. */

/** The words of a name, without accents: "J. S. Bach" → ["j", "s", "bach"]; "Rimski-Korsakow" stays one. */
const wordsOf = (name: string) =>
	searchText(name)
		.replace(/[.()]/g, ' ')
		.split(/\s+/)
		.map((word) => word.replace(/[^a-z0-9]/g, ''))
		.filter(Boolean);

/** How many letters may differ for one to be a slip of the other; short names must match exactly. */
const slips = (letters: string) => (letters.length >= 12 ? 2 : letters.length >= 6 ? 1 : 0);
const near = (a: string, b: string) => Math.abs(a.length - b.length) <= 2 && distance(a, b) <= Math.min(slips(a), slips(b));

/** Whether the first names given fit the full ones, in order: "J S", "Johann" and "" do for "Johann Sebastian". */
function firstNamesFit(short: string[], full: string[]): boolean {
	let at = 0;
	for (const word of short) {
		const found = full.findIndex((each, i) => i >= at && (word.length === 1 ? each.startsWith(word) : each === word));
		if (found === -1) return false;
		at = found + 1;
	}
	return true;
}

/** Whether `name` is a shorter or misspelled way to write `full`. */
export function meansSame(name: string, full: string): boolean {
	const [a, b] = [bare(name), bare(full)];
	if (!a || !b) return false;
	if (a === b) return true;
	const surname = bare(surnameOf(full));
	const words = wordsOf(name);
	const last = bare(surnameOf(name));
	const fullFirst = wordsOf(full).filter((word) => word !== surname);
	const first = words.filter((word) => word !== last);
	// One slip in the whole name, but never between two different first names of one length ("Johann"/"Joann" is fine).
	if (words.length > 1 && fullFirst.length && near(a, b)) return true;
	return (last === surname || near(last, surname)) && first.length < Math.max(1, fullFirst.length + 1) && firstNamesFit(first, fullFirst);
}

/** The known composers a spelling can mean: one when it's clear, several for "Strauss", none for a stranger. */
export function composersFor(name: string): string[] {
	const exact = knownByName(name);
	if (exact) return [exact.name];
	const alone = wordsOf(name).length === 1;
	return KNOWN_COMPOSERS.filter((known) => !(alone && known.fullOnly) && [known.name, ...known.aliases].some((full) => meansSame(name, full))).map((known) => known.name);
}

/** The archive's spelling of a name when there's exactly one it can mean, else undefined. */
export function fullComposer(name: string): string | undefined {
	const found = composersFor(name);
	return found.length === 1 ? found[0] : undefined;
}

/** Whether it says more than a surname; bands and known single names count as complete. */
export const isFullName = (name: string): boolean => knownByName(name)?.name === name || wordsOf(name).filter((word) => word.length > 1).length > 1;
