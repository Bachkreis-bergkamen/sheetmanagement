import { describe, expect, it } from 'vitest';
import { PASSAGE_LENGTH, passageOf, standing, summarise, type RehearsalAsk } from './asks.ts';

const ask = (email: string, passage = '', pieceId = 'egmont'): RehearsalAsk => ({ email, concertId: 'k1', pieceId, passage, askedAt: '2027-01-10T18:00:00.000Z' });

describe('passageOf', () => {
	it('keeps one short line', () => {
		expect(passageOf('  ab\n Takt  40 ')).toBe('ab Takt 40');
		expect(passageOf('x'.repeat(200))).toHaveLength(PASSAGE_LENGTH);
	});
});

describe('standing', () => {
	const held = (start: string, ...ids: string[]) => ({ start, pieceIds: new Set(ids) });

	it('drops a piece rehearsed since it was asked for', () => {
		expect(standing([ask('mia')], [held('2027-01-14T19:00:00+01:00', 'egmont')])).toEqual([]);
	});

	it('keeps one asked for after that rehearsal began, or not rehearsed there', () => {
		expect(standing([ask('mia')], [held('2027-01-10T18:30:00+01:00', 'egmont'), held('2027-01-14T19:00:00+01:00', 'jesu')])).toHaveLength(1);
	});
});

describe('summarise', () => {
	const sections: Record<string, string> = { a: 'Geige', b: 'Geige', c: 'Geige', d: 'Oboe', e: 'Oboe' };
	const sectionOf = (email: string) => sections[email];

	it('names a section and its passages from three on, and only counts the others', () => {
		const asks = [ask('a', 'ab Takt 100'), ask('b', 'ab Takt 40'), ask('c', 'ab Takt 40'), ask('d', 'Solo'), ask('e')];
		expect(summarise(asks, sectionOf).get('egmont')).toEqual({ total: 5, sections: [{ instrument: 'Geige', count: 3, passages: ['ab Takt 40', 'ab Takt 100'] }] });
	});

	it('gives nothing but the total for fewer', () => {
		expect(summarise([ask('a', 'ab Takt 3'), ask('b')], sectionOf).get('egmont')).toEqual({ total: 2, sections: [] });
	});

	it('leaves out who no longer plays, and holds no address', () => {
		const found = summarise([ask('a'), ask('gone', 'x')], sectionOf);
		expect(found.get('egmont')!.total).toBe(1);
		expect(summarise([ask('gone')], sectionOf).size).toBe(0);
	});
});
