import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** Saving answers to dates: one row per person and date, however many are saved at once (#569). */

const sheet = fakeSheet();
vi.mock('./sheet-writes.ts', () => sheet.module);
vi.mock('./env.ts', () => ({ isOn: () => true }));
vi.mock('./feedback.ts', () => ({ feedbackUser: () => null }));
vi.mock('./repertoire.ts', () => ({ getSignups: async () => null }));

const { saveSignups } = await import('./signups.ts');
const anna = { email: 'Anna@example.org', name: 'Anna' };
const rows = () => sheet.tabs.signups!.map(({ eventId, who, answer, comment }) => ({ eventId, who, answer, comment }));
const { yes, no } = t.signups.answerValues;

beforeEach(() => {
	sheet.tabs.signups = [
		{ eventId: 'a', who: 'anna@example.org', answer: yes, comment: 'komme später' },
		{ eventId: 'a', who: 'ben@example.org', answer: yes, comment: '' },
		{ eventId: 'c', who: 'anna@example.org', answer: yes, comment: 'old' },
		{ eventId: 'c', who: 'anna@example.org', answer: yes, comment: 'newer' }
	];
});

describe('saveSignups', () => {
	it('changes the answers there are, adds the others, and leaves comments and other people alone', async () => {
		await saveSignups(
			[
				{ event: { id: 'a', label: 'Probe' }, answer: 'no' },
				{ event: { id: 'b', label: 'Konzert' }, answer: 'yes' },
				{ event: { id: 'c', label: 'Probe 2' }, answer: 'no' }
			],
			anna
		);
		expect(rows()).toEqual([
			{ eventId: 'a', who: 'anna@example.org', answer: no, comment: 'komme später' },
			{ eventId: 'a', who: 'ben@example.org', answer: yes, comment: '' },
			// Entered twice by hand: the newest row stays.
			{ eventId: 'c', who: 'anna@example.org', answer: no, comment: 'newer' },
			{ eventId: 'b', who: 'anna@example.org', answer: yes, comment: undefined }
		]);
	});

	it('writes nothing when nothing was answered', async () => {
		const before = structuredClone(rows());
		await saveSignups([], anna);
		expect(rows()).toEqual(before);
	});
});
