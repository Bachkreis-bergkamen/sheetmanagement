import { describe, expect, it } from 'vitest';
import type { LibraryConcert } from './library.ts';
import { gapsOf } from './website-gaps.ts';

/** What the website lacks per concert (#640). */

const concert = (id: string, start: string, daysUntil: number, more: object = {}, event: object = {}) =>
	({ id, title: id, program: [{ title: 'Egmont' }], event: { displayTitle: id, start, allDay: false, past: daysUntil < 0, daysUntil, date: { long: start }, ...event }, ...more }) as unknown as LibraryConcert;
const of = (concerts: LibraryConcert[], published: string[] = [], details = {}, sales: string[] = [], mails: string[] = []) => gapsOf({ concerts, today: '2027-01-10' }, new Set(published), new Map(Object.entries(details)), new Set(sales), new Set(mails));
const gaps = (found: ReturnType<typeof gapsOf>) => found.map(({ id, missing }) => [id, missing.map(({ gap }) => gap)]);

describe('what the website lacks', () => {
	it('names each gap of a published concert with the way to its field', () => {
		const [found] = of([concert('a/b', '2027-03-01', 50, { program: [] }, { allDay: true })], ['a/b']);
		expect(found.missing).toEqual([
			{ gap: 'text', href: '/kalender/a%2Fb?planung&website=textDe#website' },
			{ gap: 'textEn', href: '/kalender/a%2Fb?planung&website=textEn#website' },
			{ gap: 'admission', href: '/kalender/a%2Fb?planung&website=ticketNoteDe#website' },
			{ gap: 'programme', href: '/kalender/a%2Fb/programm' },
			{ gap: 'time', href: '/kalender/a%2Fb?bearbeiten' }
		]);
		expect(found.urgent).toBe(false);
	});

	it('says that one isn’t published, without asking for texts that can’t be entered yet', () => {
		expect(gaps(of([concert('a', '2027-02-01', 22)]))).toEqual([['a', ['publish']]]);
	});

	it('leaves out complete concerts; a sale or a link says enough about admission', () => {
		const text = { de: 'Schön', en: 'Nice' };
		const all = [concert('note', '2027-02-01', 22), concert('sale', '2027-02-02', 23), concert('link', '2027-02-03', 24)];
		expect(of(all, ['note', 'sale', 'link'], { note: { text, ticketNote: { de: 'frei' } }, sale: { text }, link: { text, ticketUrl: 'https://x' } }, ['sale'])).toEqual([]);
	});

	it('asks for the mail to those who signed up while it is due', () => {
		const complete = { a: { text: { de: 'Schön', en: 'Nice' }, ticketNote: { de: 'frei' } } };
		expect(gaps(of([concert('a', '2027-01-20', 10)], ['a'], complete, [], ['a']))).toEqual([['a', ['mail']]]);
	});

	it('goes by date, without past and tentative concerts, and is urgent six weeks before', () => {
		const found = of([concert('late', '2027-02-22', 43), concert('soon', '2027-02-21', 42), concert('past', '2027-01-01', -9), concert('maybe', '2027-02-01', 22, {}, { tentative: true })]);
		expect(found.map(({ id, urgent }) => [id, urgent])).toEqual([['soon', true], ['late', false]]);
	});
});
