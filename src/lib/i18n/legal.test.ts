import { describe, expect, it } from 'vitest';
import type { LegalSection } from './legal.de.ts';
import { legal as de } from './legal.de.ts';
import { legal as en } from './legal.en.ts';

const c = { name: 'Musterorchester' };
const textOf = (sections: LegalSection[]) => sections.flatMap((section) => [section.heading, ...section.paragraphs, ...(section.list ?? [])]).join('\n');
const shape = (sections: LegalSection[]) => sections.map((section) => [section.paragraphs.length, section.list?.length ?? 0]);

describe('the privacy notice', () => {
	it('names no Google Sheet: all data is in the database (#546)', () => {
		expect(textOf(de.privacy.sections(c))).not.toMatch(/tabelle/i);
		expect(textOf(en.privacy.sections(c))).not.toMatch(/\bsheets?\b/i);
	});

	it('has the same sections, paragraphs and list items in both languages', () => {
		expect(shape(en.privacy.sections(c))).toEqual(shape(de.privacy.sections(c)));
		expect(shape(en.terms.sections(c))).toEqual(shape(de.terms.sections(c)));
	});
});
