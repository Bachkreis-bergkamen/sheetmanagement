import { describe, expect, it } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { shareText, ticketTools } from './date-page.ts';
import { foldPast } from './fold-past.ts';

describe('shareText', () => {
	it('says when, where and what is played', () => {
		expect(shareText({ title: 'Herbstkonzert', when: 'Montag, 18:00', location: 'Aula', program: [{ title: 'Suite' }, { title: 'Air' }] })).toBe(
			`Herbstkonzert\nMontag, 18:00\nAula\n\n${t.concert.program}:\n1. Suite\n2. Air`
		);
	});

	it('leaves out what is not known', () => {
		expect(shareText({ title: 'Probe', when: 'Montag', location: undefined, program: [] })).toBe('Probe\nMontag');
	});
});

describe('foldPast', () => {
	const past = { id: 'a', past: true };
	const next = { id: 'b', past: false };

	it('folds past rehearsals away while there are some to come', () => {
		expect(foldPast([past, next])).toEqual({ folded: [past], shown: [next] });
	});

	it('lists them all once the last one is over', () => {
		expect(foldPast([past])).toEqual({ folded: [], shown: [past] });
	});
});

describe('ticketTools', () => {
	it('shows the door and the sale to those who run them', () => {
		expect(ticketTools(null)).toEqual([]);
		expect(ticketTools({ doorUrl: '/einlass/k1', manageUrl: undefined }).map((link) => link.href)).toEqual(['/einlass/k1']);
	});
});
