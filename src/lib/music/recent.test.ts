import { describe, expect, it } from 'vitest';
import { newSince, newsPeriod, periodOf, pieceNews } from './recent.ts';

const now = Date.parse('2026-11-30T12:00:00Z');
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();
const part = (label: string, addedAt: string | undefined, extra: { status?: 'ok' | 'missing'; instruments?: string[]; subfolder?: string } = {}) => ({
	label,
	addedAt,
	status: extra.status ?? ('ok' as const),
	instruments: extra.instruments ?? [label],
	...(extra.subfolder ? { subfolder: extra.subfolder } : {})
});

describe('pieceNews', () => {
	it('is a new piece when all its music arrived lately', () => {
		const news = pieceNews([part('Partitur', daysAgo(2)), part('Flöte', daysAgo(3))], now, new Set());
		expect(news).toEqual({
			at: daysAgo(2),
			newPiece: true,
			parts: [
				{ label: 'Partitur', at: daysAgo(2), mine: false },
				{ label: 'Flöte', at: daysAgo(3), mine: false }
			]
		});
	});

	it('lists only the new parts of an older piece, and marks the member’s', () => {
		const news = pieceNews([part('Partitur', daysAgo(400)), part('Horn in F', daysAgo(5), { instruments: ['Horn'] }), part('Flöte', daysAgo(400))], now, new Set(['Horn']));
		expect(news?.newPiece).toBe(false);
		expect(news?.parts).toEqual([{ label: 'Horn in F', at: daysAgo(5), mine: true }]);
	});

	it('leaves out placeholders, old parts and parts without a known time', () => {
		expect(pieceNews([part('Horn', daysAgo(1), { status: 'missing' }), part('Flöte', daysAgo(40)), part('Oboe', undefined)], now, new Set())).toBeUndefined();
		// A placeholder doesn't keep the rest from being a new piece.
		expect(pieceNews([part('Horn', daysAgo(400), { status: 'missing' }), part('Flöte', daysAgo(1))], now, new Set())?.newPiece).toBe(true);
	});

	it('names the movement, once per label', () => {
		const news = pieceNews(
			[part('Horn', daysAgo(1), { subfolder: '2. Satz' }), part('Horn', daysAgo(1), { subfolder: '4. Satz' }), part('Horn', daysAgo(2), { subfolder: '2. Satz' })],
			now,
			new Set()
		);
		expect(news?.parts.map((each) => each.label)).toEqual(['Horn · 2. Satz', 'Horn · 4. Satz']);
		expect(news?.section).toBeUndefined();
	});

	it('names a movement that arrived as a whole once', () => {
		const news = pieceNews(
			[part('Horn', daysAgo(400), { subfolder: '1. Satz' }), part('Horn', daysAgo(1), { subfolder: '4. Satz' }), part('Flöte', daysAgo(1), { subfolder: '4. Satz' })],
			now,
			new Set()
		);
		expect(news).toMatchObject({ newPiece: false, section: '4. Satz' });
		expect(news?.parts.map((each) => each.label)).toEqual(['Horn', 'Flöte']);
	});
});

describe('periodOf', () => {
	it('groups by the last week, the one before and earlier', () => {
		expect(periodOf(daysAgo(0), now)).toBe('week');
		expect(periodOf(daysAgo(6.9), now)).toBe('week');
		expect(periodOf(daysAgo(7), now)).toBe('lastWeek');
		expect(periodOf(daysAgo(20), now)).toBe('earlier');
	});
});

describe('newSince', () => {
	it('counts from the last visit and keeps that for the rest of this one', () => {
		const first = newSince({ lastVisit: daysAgo(3) }, now);
		expect(first).toEqual({ since: Date.parse(daysAgo(3)), lastVisit: daysAgo(0), session: daysAgo(3) });
		// Back from a piece: the visit's start stays, though the last visit is now.
		expect(newSince({ lastVisit: first.lastVisit, session: first.session }, now).since).toBe(Date.parse(daysAgo(3)));
	});

	it('looks two weeks back on a first visit, or when what was kept is unreadable', () => {
		expect(newSince({}, now).since).toBe(Date.parse(daysAgo(14)));
		expect(newSince({ lastVisit: 'kaputt', session: null }, now).since).toBe(Date.parse(daysAgo(14)));
	});

	it('keeps when the list was taken from Drive, so what is indexed later still counts as new (#428)', () => {
		// Uploaded 2 days ago, the index from 3 days ago: the visit doesn't see it yet.
		const visit = newSince({ lastVisit: daysAgo(10) }, now, daysAgo(3));
		expect(visit.lastVisit).toBe(daysAgo(3));
		const next = newSince({ lastVisit: visit.lastVisit }, now);
		expect(Date.parse(daysAgo(2)) > next.since).toBe(true);
		// An index time from the future (a skewed clock) or unreadable one counts as now.
		expect(newSince({}, now, daysAgo(-1)).lastVisit).toBe(daysAgo(0));
		expect(newSince({}, now, 'kaputt').lastVisit).toBe(daysAgo(0));
	});
});

describe('newsPeriod', () => {
	it('puts a piece by when its newest music came', () => {
		expect(newsPeriod({ at: daysAgo(2) }, now)).toBe('week');
		expect(newsPeriod({ at: daysAgo(10) }, now)).toBe('lastWeek');
		expect(newsPeriod({ at: daysAgo(20) }, now)).toBe('earlier');
	});

	it('keeps a piece with nothing new apart from the periods (#426)', () => {
		expect(newsPeriod(undefined, now)).toBe('none');
	});
});
