import { describe, expect, it } from 'vitest';
import { formData } from '#lib/testing/form.ts';
import { dateInfoFromForm, dateInfoLines } from './date-info.ts';

describe('dateInfoFromForm', () => {
	it('keeps what was filled in and leaves the rest out', () => {
		expect(dateInfoFromForm(formData({ arrive: '16:15', meet: ' Bühneneingang ', wear: '', bring: 'Notenständer', note: ' ' }))).toEqual({
			info: { arrive: '16:15', meet: 'Bühneneingang', bring: 'Notenständer' }
		});
		expect(dateInfoFromForm(formData({}))).toEqual({ info: {} });
	});

	it.each([
		['16:15:00', '16:15'],
		['08:05', '08:05']
	])('reads the time %s', (sent, arrive) => {
		expect(dateInfoFromForm(formData({ arrive: sent }))).toEqual({ info: { arrive } });
	});

	it.each(['25:00', '16:15 Uhr', 'abends'])('refuses %s as a time', (arrive) => {
		expect(dateInfoFromForm(formData({ arrive }))).toEqual({ problem: 'bad-time' });
	});
});

describe('dateInfoLines', () => {
	it('puts the time and the place on one line and skips what is missing', () => {
		expect(dateInfoLines({ arrive: '16:15', meet: 'Bühneneingang', wear: 'Schwarz' }).map((line) => line.text)).toEqual(['bis 16:15 Uhr · Bühneneingang', 'Schwarz']);
		expect(dateInfoLines({ meet: 'Foyer' }).map((line) => line.text)).toEqual(['Foyer']);
		expect(dateInfoLines({})).toEqual([]);
	});
});
