import { movementsIn, movementWord, withMovements } from './sections.ts';
import { searchText } from './text.ts';
import { pickableSections } from './my-parts.ts';
import type { PieceDetail } from './types.ts';

/**
 * Picking parts of a piece kept in subfolders for a programme (#361): movements by number
 * ("2. Satz"), any other subfolder by its name ("Ouvertüre"). Apart from sections.ts, so pages
 * that only name sections don't load it.
 */

/** A part of a piece a programme can pick: a movement by its number, any other subfolder by its name ("Ouvertüre"). */
export interface SectionChoice {
	number?: number;
	label: string;
}

/** The words of a text as search compares them (lower case, no accents), each with where it stands. */
const wordsOf = (text: string) =>
	[...text.matchAll(/[\p{L}\p{N}]+/gu)].map((match) => ({ start: match.index, end: match.index + match[0].length, word: searchText(match[0]).replace(/[^\p{L}\p{N}]/gu, '') }));

/** Words that may stand next to the names a note picks: "nur Ouvertüre", "Ouvertüre und Finale". */
const FILLER = new Set(['nur', 'only', 'und', 'and', 'sowie', 'plus']);

/**
 * The choices a note picks by name, and the note without them. Names count where withPicked
 * writes them: in the note's first part (after any movements), when that holds nothing else
 * but "&" and "nur": "Ouvertüre & Finale, ohne Wiederholung", but not "mit Chor aus Unna".
 * Accents and case don't matter, and longer names go first, so "Finale" isn't found in "Finale II".
 */
function namedIn(note: string, choices: SectionChoice[]): { names: SectionChoice[]; rest: string } {
	const text = withMovements(note, []);
	const lead = /^[^,;]*/.exec(text)?.[0] ?? '';
	const words = wordsOf(lead);
	const used = new Set<number>();
	const names = choices
		.filter((choice) => choice.number === undefined)
		.map((choice) => ({ choice, words: wordsOf(choice.label).map((token) => token.word) }))
		.filter((name) => name.words.length)
		.sort((a, b) => b.words.length - a.words.length)
		.filter((name) => {
			for (let i = 0; i + name.words.length <= words.length; i++) {
				const at = name.words.map((_, j) => i + j);
				if (at.every((index, j) => !used.has(index) && words[index].word === name.words[j])) {
					at.forEach((index) => used.add(index));
					return true;
				}
			}
			return false;
		});
	const onlyNames = names.length && words.every((token, i) => used.has(i) || FILLER.has(token.word));
	if (!onlyNames) return { names: [], rest: text };
	return { names: choices.filter((choice) => names.some((name) => name.choice === choice)), rest: text.slice(lead.length).replace(/^[\s,;·–-]+/, '') };
}

/** The choices a programme note names: movements by number ("2. Satz"), the others by name ("Ouvertüre"; see namedIn). */
export function pickedIn(note: string | undefined, choices: SectionChoice[]): SectionChoice[] {
	const numbers = movementsIn(note);
	const { names } = namedIn(note ?? '', choices);
	return choices.filter((choice) => (choice.number !== undefined ? numbers.includes(choice.number) : names.includes(choice)));
}

/**
 * The note with these choices named in front, in place of the ones it named: "1. & 3. Satz",
 * "Ouvertüre & Finale", "2. Satz & Kadenz"; none: the whole piece.
 */
export function withPicked(note: string, picked: SectionChoice[], all: SectionChoice[]): string {
	const { rest } = namedIn(note, all);
	const numbered = all.filter((choice) => choice.number !== undefined);
	const numbers = picked.flatMap((choice) => choice.number ?? []);
	const named = [withMovements('', numbers, movementWord(numbered.map((choice) => choice.label))), ...picked.filter((choice) => choice.number === undefined).map((choice) => choice.label)];
	return [named.filter(Boolean).join(' & '), rest].filter(Boolean).join(', ');
}

/**
 * What a programme can pick from, for a piece kept in subfolders (a folder per movement, or
 * "Ouvertüre", "Finale"): movements in order, then the others by name. None for fewer than two.
 * Category folders ("Weihnachten") are no piece of their own: their subfolders are pieces.
 */
export function sectionChoices(detail: Pick<PieceDetail, 'sections'>): SectionChoice[] {
	const choices = pickableSections(detail).map((section) => (section.movement !== undefined ? { number: section.movement, label: section.label } : { label: section.label }));
	return choices.length > 1 ? choices.sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity)) : [];
}

/** The subfolders other than movements a programme note names by name ("Ouvertüre"): their keys. */
export function namedSections(detail: Pick<PieceDetail, 'sections'>, note: string | undefined): string[] {
	const others = pickableSections(detail).filter((section) => section.movement === undefined);
	const named = pickedIn(note, others.map((section) => ({ label: section.label })));
	return others.filter((section) => named.some((choice) => choice.label === section.label)).map((section) => section.key);
}
