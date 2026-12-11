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

const words = (text: string) => ` ${searchText(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The choices a programme note names: movements by number ("2. Satz"), the others by name ("Ouvertüre"). */
export function pickedIn(note: string | undefined, choices: SectionChoice[]): SectionChoice[] {
	const numbers = movementsIn(note);
	const text = words(note ?? '');
	return choices.filter((choice) => (choice.number !== undefined ? numbers.includes(choice.number) : text.includes(words(choice.label))));
}

/**
 * The note with these choices named in front, in place of the ones it named: "1. & 3. Satz",
 * "Ouvertüre & Finale", "2. Satz & Kadenz"; none: the whole piece.
 */
export function withPicked(note: string, picked: SectionChoice[], all: SectionChoice[]): string {
	let rest = withMovements(note, []);
	for (const choice of all.filter((choice) => choice.number === undefined)) {
		rest = rest.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(choice.label)}(?![\\p{L}\\p{N}])`, 'giu'), '');
	}
	rest = rest
		.replace(/\s*&\s*(?:&\s*)+/g, ' & ')
		.replace(/(^|,)\s*&\s*/g, '$1 ')
		.replace(/\s*&\s*(?=,|$)/g, '')
		.replace(/^[\s,;·–-]+|[\s,;·–-]+$/g, '')
		.replace(/\s{2,}/g, ' ');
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
