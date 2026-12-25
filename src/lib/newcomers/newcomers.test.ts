import { describe, expect, it } from 'vitest';
import { goesOn, inOrder, mailTo, readPlaying } from './newcomers.ts';

describe('newcomers from the website', () => {
	it('are read from the form, with an orchestra only when it is one of ours', () => {
		expect(readPlaying({ instrument: ' Fagott \n', orchestra: 'A', extra: 1 }, ['EO', 'A'])).toEqual({ instrument: 'Fagott', orchestra: 'A' });
		expect(readPlaying({ instrument: 'x'.repeat(500), orchestra: 'XY' }, ['EO'])).toEqual({ instrument: 'x'.repeat(100), orchestra: '' });
	});

	it('are nothing without an instrument', () => {
		for (const value of [undefined, null, 'Fagott', {}, { instrument: ' ' }, { instrument: ['x'] }]) expect(readPlaying(value, ['EO'])).toBeNull();
	});

	it('are listed unanswered first, the longest waiting on top', () => {
		const one = (email: string, askedAt: string, answeredAt: string | null = null) => ({ email, name: '', instrument: '', orchestra: '', askedAt, answeredAt });
		expect(inOrder([one('c', '2027-01-03'), one('done', '2027-01-01', '2027-01-02'), one('b', '2027-01-02')]).map((each) => each.email)).toEqual(['b', 'c', 'done']);
	});

	it('go after 60 days', () => {
		expect(goesOn('2027-01-01T10:00:00.000Z')).toBe('2027-03-02');
	});

	it('get a mail whose address can add no recipients', () => {
		expect(mailTo('a&cc=b@x.org', 'Hallo & so', 'Zeile 1\nZeile 2')).toBe('mailto:a%26cc%3Db@x.org?subject=Hallo%20%26%20so&body=Zeile%201%0AZeile%202');
	});
});
