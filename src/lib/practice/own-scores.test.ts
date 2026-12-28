import { describe, expect, it } from 'vitest';
import { isPdf, scoreHref, titleFrom } from './own-scores.ts';

describe('own scores', () => {
	it.each([
		['IMSLP12345-PMLP00123-Dvorak_-_Cello_Concerto.pdf', 'Dvorak - Cello Concerto'],
		['IMSLP762091-PMLP4951-Op104_Vc.PDF', 'Op104 Vc'],
		['Popper Etüden (1).pdf', 'Popper Etüden'],
		['Noten 2.0.pdf', 'Noten 2.0']
	])('reads a title from "%s"', (file, title) => expect(titleFrom(file)).toBe(title));

	it('knows a PDF by what is in it, not by its name', async () => {
		expect(await isPdf(new Blob(['\n%PDF-1.4 …']))).toBe(true);
		expect(await isPdf(new Blob(['<!doctype html>']))).toBe(false);
	});

	it('opens a score on the one page that is kept offline', () => expect(scoreHref('a b')).toBe('/ueben/eigene?stueck=a%20b'));
});
