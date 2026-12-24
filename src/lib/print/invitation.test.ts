import { describe, expect, it } from 'vitest';
import type { PublicConcert } from '#lib/server/public-concerts.ts';
import { invitationText, invitationTo, programLines, timeOf } from './invitation.ts';
import { paletteOf } from './invite-poster.ts';

const concert = {
	id: 'k',
	title: 'Winterkonzert',
	date: '2027-01-18',
	dateText: '',
	location: 'Aula, Hauptstraße 1, Musterstadt',
	orchestras: ['EO'],
	partners: [{ shortName: 'KCH', name: 'Kammerchor' }],
	program: [{ title: 'Air', composer: 'Bach', orchestra: 'EO' }, { title: 'Zugabe' }],
	ticketNote: { de: 'Eintritt frei', en: 'Free entry' },
	ticketUrl: 'https://example.org/karten'
} satisfies Omit<PublicConcert, 'slug'>;
const date = { long: 'Montag, 18. Januar 2027', time: '18:00 – 20:00' };

describe('invitationTo', () => {
	it('takes the date and the place apart, and only says when it starts', () => {
		const invitation = invitationTo(concert, date);
		expect(invitation).toMatchObject({ day: '18. Januar 2027', weekday: 'Montag', starts: '18:00', place: 'Aula', address: 'Hauptstraße 1, Musterstadt', partners: ['Kammerchor'], ticketNote: 'Eintritt frei' });
		expect(timeOf(invitation)).toBe('Montag, 18:00 Uhr');
	});

	it('does without a time, a place and tickets', () => {
		const invitation = invitationTo({ ...concert, location: undefined, ticketNote: undefined, ticketUrl: undefined }, { long: 'Montag, 18. Januar 2027', time: '' });
		expect(invitation.starts).toBeUndefined();
		expect(invitation.place).toBeUndefined();
		expect(timeOf(invitation)).toBe('Montag');
	});
});

describe('invitationText', () => {
	it('says what, when, where, what is played and how to get in', () => {
		expect(invitationText(invitationTo(concert, date))).toBe(
			[
				'Kommst du zu unserem Konzert?',
				'',
				'Winterkonzert mit Kammerchor',
				'Montag, 18. Januar 2027, 18:00 Uhr',
				'Aula, Hauptstraße 1, Musterstadt',
				'',
				'Wir spielen:',
				'– Bach: Air',
				'– Zugabe',
				'',
				'Eintritt frei',
				'https://example.org/karten'
			].join('\n')
		);
	});

	it('leaves out what nobody entered yet', () => {
		const bare = invitationTo({ ...concert, partners: [], program: [], location: undefined, ticketNote: undefined, ticketUrl: undefined }, date);
		expect(invitationText(bare)).toBe('Kommst du zu unserem Konzert?\n\nWinterkonzert\nMontag, 18. Januar 2027, 18:00 Uhr');
	});
});

describe('programLines', () => {
	const many = ['Bach', 'Grieg', 'Bach, Gounod', 'Trad.', 'Mozart', 'Orff'].map((composer, i) => ({ composer, title: `Stück ${i}` }));

	it('names a few pieces, and only the composers of many, each once', () => {
		expect(programLines(many.slice(0, 2))).toEqual(['Bach: Stück 0', 'Grieg: Stück 1']);
		expect(programLines(many)).toEqual(['Musik von Bach, Grieg, Mozart, Orff']);
	});

	it('says when there are more composers than fit', () => {
		const pieces = [...'ABCDEFGH'].map((composer) => ({ composer, title: 'x' }));
		expect(programLines(pieces)).toEqual(['Musik von A, B, C, D, E, F und anderen']);
	});

	it('names the first pieces of many when no composer is known', () => {
		expect(programLines([...'ABCDEFGH'].map((title) => ({ title })))).toEqual(['A', 'B', 'C', 'D', 'E']);
	});
});

it("draws in the orchestra's colours, and in black with its accent", () => {
	const brand = { cover: { field: '#f3c50b', ink: '#0b0b0a' }, accentDark: '#e6b422' };
	expect(paletteOf('colour', brand)).toMatchObject({ field: '#f3c50b', ink: '#0b0b0a', accent: '#0b0b0a' });
	expect(paletteOf('black', brand)).toMatchObject({ field: '#0b0b0a', accent: '#e6b422' });
});
