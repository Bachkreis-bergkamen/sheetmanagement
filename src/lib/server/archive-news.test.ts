import { describe, expect, it } from 'vitest';
import type { Part } from '#lib/music/types.ts';
import { pickHomeNews } from './archive-news.ts';

const now = Date.parse('2026-11-30T12:00:00Z');
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();
const part = (label: string, addedAt: string, instruments = [label]) => ({ label, addedAt, instruments, status: 'ok' }) as Part;
const piece = (id: string, parts: Part[], title = id) => ({ id, title, detail: { parts } });

describe('pickHomeNews', () => {
	it('puts a new part for the member first, then the newest, three at most, two weeks back', () => {
		const picked = pickHomeNews(
			[
				piece('alt', [part('Flöte', daysAgo(20))]),
				piece('neu-1', [part('Flöte', daysAgo(1))]),
				piece('neu-2', [part('Oboe', daysAgo(2))]),
				piece('neu-3', [part('Horn', daysAgo(3))]),
				piece('meins', [part('Geige II', daysAgo(10)), part('Partitur', daysAgo(400))])
			],
			new Set(['Geige II']),
			now
		);
		expect(picked.map((each) => each.id)).toEqual(['meins', 'neu-1', 'neu-2']);
		expect(picked[0].news.parts).toEqual([{ label: 'Geige II', at: daysAgo(10), mine: true }]);
	});

	it('names a piece by its title in the sheet, not its Drive folder (#430)', () => {
		const picked = pickHomeNews([piece('sinfonie', [part('Flöte', daysAgo(1))], 'Sinfonie Nr. 4, 2. Satz')], new Set(), now);
		expect(picked[0].title).toBe('Sinfonie Nr. 4, 2. Satz');
	});

	it('leaves out pieces only in the sheet', () => {
		expect(pickHomeNews([{ id: 'nur-tabelle', title: 'Nur in der Tabelle' }], new Set(), now)).toEqual([]);
	});
});
