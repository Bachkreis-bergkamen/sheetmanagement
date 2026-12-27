import { describe, expect, it } from 'vitest';
import { myYear, type YearSource } from './my-year.ts';
import { MAX_TITLES, yearStory } from './year-story.ts';

const concert = (id: string, day: string, pieces: string[]) => ({ id, title: id, dateKey: day, program: pieces.map((title) => ({ title, composer: 'Grieg' })) }) as unknown as YearSource['played'][number] & { title: string };
const kinds = (source: Partial<YearSource>) => yearStory(myYear(2026, { played: [], all: [], rehearsals: [], practice: [], ...source } as YearSource<ReturnType<typeof concert>>)).map((slide) => slide.kind);

describe('yearStory', () => {
	it('tells everything a full year has', () => {
		const played = [concert('Sommerkonzert', '2026-06-20', ['Morgenstimmung', 'Hochzeitstag'])];
		expect(kinds({ played, all: played, rehearsals: ['2026-06-01'], practice: [{ day: '2026-05-01', seconds: 600 }] })).toEqual(['start', 'concerts', 'rehearsals', 'pieces', 'debuts', 'practice', 'end']);
	});

	it('skips what the year has nothing of', () => {
		expect(kinds({ rehearsals: ['2026-06-01'] })).toEqual(['start', 'rehearsals', 'end']);
	});

	it('is no story with practice time alone, which stays off the picture to share', () => {
		expect(kinds({ practice: [{ day: '2026-05-01', seconds: 600 }] })).toEqual([]);
	});

	it('names a busiest month only when one leads', () => {
		const busiest = (rehearsals: string[]) => yearStory(myYear(2026, { played: [], all: [], practice: [], rehearsals })).find((slide) => slide.kind === 'rehearsals');
		expect(busiest(['2026-03-01', '2026-03-08', '2026-09-01'])).toMatchObject({ busiest: 2 });
		expect(busiest(['2026-03-01', '2026-09-01'])).toMatchObject({ busiest: undefined });
	});

	it('names no more concerts than fit on a phone, and still counts all', () => {
		const played = Array.from({ length: 9 }, (_, i) => concert(`Konzert ${i}`, `2026-0${i + 1}-10`, []));
		const slide = yearStory(myYear(2026, { played, all: played, practice: [], rehearsals: [] }))[1];
		expect(slide).toMatchObject({ kind: 'concerts', count: 9 });
		expect(slide.kind === 'concerts' && slide.titles).toHaveLength(MAX_TITLES);
	});
});
