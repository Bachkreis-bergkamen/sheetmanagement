import { describe, expect, it } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { foldPast, planningTools, shareText, ticketTools } from './date-page.ts';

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

describe('planningTools', () => {
	const none = { canEdit: false, suggestions: 0, jointUrl: undefined, jointNames: [] };
	const concert = { id: 'k1', rehearsalPlanUrl: undefined, addRehearsalUrl: undefined, planning: {} };

	it('offers the programme only to those who may edit it', () => {
		expect(planningTools({ ...concert, program: { ...none, suggestions: 2, jointUrl: '/zusammen' } })).toEqual([]);
		expect(planningTools({ ...concert, program: { ...none, canEdit: true } }).map((link) => link.href)).toEqual(['/kalender/k1/programm']);
	});

	it('adds suggestions, the plan, attendance and what to print where there are any', () => {
		const links = planningTools({
			id: 'k1',
			program: { canEdit: true, suggestions: 2, jointUrl: '/zusammen', jointNames: ['EO', 'A'] },
			rehearsalPlanUrl: '/plan',
			addRehearsalUrl: '/neu',
			planning: { attendanceUrl: { href: '/anwesenheit', label: 'Montag' }, printUrl: '/drucken', reportUrl: '/musikfolge' }
		});
		expect(links.map((link) => link.href)).toEqual(['/kalender/k1/programm', '/kalender/k1/programm', '/zusammen', '/plan', '/neu', '/anwesenheit', '/drucken', '/musikfolge']);
		expect(links[5].note).toBe('Montag');
		// The list is keyed by its texts.
		expect(new Set(links.map((link) => link.text)).size).toBe(links.length);
	});
});

describe('ticketTools', () => {
	it('shows the door and the sale to those who run them', () => {
		expect(ticketTools(null)).toEqual([]);
		expect(ticketTools({ doorUrl: '/einlass/k1', manageUrl: undefined }).map((link) => link.href)).toEqual(['/einlass/k1']);
	});
});
