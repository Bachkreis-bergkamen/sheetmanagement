import { describe, expect, it } from 'vitest';
import { formData } from '#lib/testing/form.ts';
import { centsFrom, checkIsDue, serviceFromForm, totalCents } from './service.ts';

const today = '2027-01-15';

describe('centsFrom', () => {
	it.each([
		['45', 4500],
		['45,5', 4550],
		['45.50 €', 4550],
		['1.234,50', 123450],
		['1.234', 123400],
		['0', 0]
	])('reads %s', (text, cents) => expect(centsFrom(text)).toBe(cents));

	it.each(['etwa 40', '-5', '1,2,3', '12.3456', '999999999'])('refuses %s', (text) => expect(centsFrom(text)).toBeNull());
});

describe('serviceFromForm', () => {
	it('reads an entry with the next check', () => {
		expect(serviceFromForm(formData({ kind: 'check', day: '2027-01-10', what: ' Bogen neu bezogen ', workshop: 'Geigenbau', cost: '65', next: '2028-01-10' }), today)).toEqual({
			values: { kind: 'check', day: '2027-01-10', what: 'Bogen neu bezogen', workshop: 'Geigenbau', cents: 6500 },
			next: '2028-01-10'
		});
	});

	it('takes today and no cost when they are left empty', () => {
		expect(serviceFromForm(formData({ what: 'Neue Saiten' }), today)).toEqual({ values: { kind: 'repair', day: today, what: 'Neue Saiten' } });
	});

	it.each([
		[{ what: '' }, 'what-missing'],
		[{ what: 'x', day: '2027-01-16' }, 'bad-date'],
		[{ what: 'x', cost: 'viel' }, 'bad-cost'],
		[{ what: 'x', day: '2027-01-10', next: '2027-01-10' }, 'next-not-later']
	])('refuses %j', (fields, problem) => {
		expect(serviceFromForm(formData(fields as Record<string, string>), today)).toEqual({ problem });
	});
});

it('adds up what the entries cost', () => expect(totalCents([{ cents: 6500 }, {}, { cents: 1050 }])).toBe(7550));

describe('checkIsDue', () => {
	it.each([
		['2027-01-29', 'available', true],
		['2027-01-30', 'available', false],
		['2026-12-01', 'repair', true],
		['2026-12-01', 'retired', false],
		[undefined, 'available', false]
	] as const)('due %s, %s: %s', (checkDue, status, due) => expect(checkIsDue({ checkDue, status }, today)).toBe(due));
});
