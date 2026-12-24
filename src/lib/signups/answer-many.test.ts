import { describe, expect, it } from 'vitest';
import { formData } from '#lib/testing/form.ts';
import { answerField, changedAnswers, datesWithin, wasField } from './answer-many.ts';

describe('changedAnswers', () => {
	it('takes what the member changed, not what stood there already', () => {
		const data = formData({ [answerField('a')]: 'yes', [wasField('a')]: '', [answerField('b')]: 'no', [wasField('b')]: 'no', [answerField('c')]: 'maybe', [wasField('c')]: 'yes' });
		expect(changedAnswers(data, ['a', 'b', 'c'])).toEqual([
			{ id: 'a', answer: 'yes' },
			{ id: 'c', answer: 'maybe' }
		]);
	});

	it('leaves out dates without an answer, unknown words and dates the member does not see', () => {
		const data = formData({ [wasField('a')]: '', [answerField('b')]: 'perhaps', [answerField('hidden')]: 'yes' });
		expect(changedAnswers(data, ['a', 'b'])).toEqual([]);
	});
});

describe('datesWithin', () => {
	const dates = [
		{ id: 'before', from: '2027-02-01', to: '2027-02-01' },
		{ id: 'first', from: '2027-02-08', to: '2027-02-08' },
		{ id: 'weekend', from: '2027-02-19', to: '2027-02-21' },
		{ id: 'after', from: '2027-02-22', to: '2027-02-22' }
	];

	it.each([
		['both days count', '2027-02-08', '2027-02-19', ['first', 'weekend']],
		['a rehearsal weekend that has begun counts', '2027-02-21', '2027-02-21', ['weekend']],
		['the days the wrong way round', '2027-02-19', '2027-02-08', ['first', 'weekend']],
		['a day missing', '2027-02-08', '', []]
	])('%s', (_, from, to, ids) => {
		expect(datesWithin(dates, from, to).map((date) => date.id)).toEqual(ids);
	});
});
