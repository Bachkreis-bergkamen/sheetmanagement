import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FoundRecording } from './recording-match.ts';

const sources = { works: vi.fn(), recordings: vi.fn(), length: vi.fn() };
vi.mock('./wikidata.ts', async (original) => ({ ...(await original<object>()), searchWorks: (...args: unknown[]) => sources.works(...args) }));
vi.mock('#lib/find-recordings.ts', async (original) => ({ ...(await original<object>()), findRecordings: (...args: unknown[]) => sources.recordings(...args) }));
vi.mock('#lib/video-length.ts', () => ({ videoLength: (id: string) => sources.length(id) }));

const { NoSearchesLeftError } = await import('#lib/find-recordings.ts');
const { isEmpty, reviewCard } = await import('./review-card.ts');
type Piece = Parameters<typeof reviewCard>[0];

const WORDS = { genres: ['Pop'], knownComposers: [] };
const VIDEO: FoundRecording = { id: 'aaaaaaaaaaa', title: 'x', channel: 'y', seconds: 200, fits: true, lengthFits: true };
const piece = (more: Partial<Piece>): Piece => ({ id: 'p', title: 'Dancing Queen', composer: 'ABBA', gaps: [], known: [], ...more });

beforeEach(() => {
	sources.works.mockReset().mockResolvedValue([]);
	sources.recordings.mockReset().mockResolvedValue([VIDEO]);
	sources.length.mockReset().mockResolvedValue('3:20');
});

describe('a card of suggestions', () => {
	it('asks only the sources that can fill what is missing', async () => {
		expect((await reviewCard(piece({ gaps: ['recording', 'duration'] }), WORDS)).recordings).toEqual([VIDEO]);
		expect(sources.works).not.toHaveBeenCalled();
		await reviewCard(piece({ gaps: ['catalogue'] }), WORDS);
		expect(sources.works).toHaveBeenCalledOnce();
		expect(sources.recordings).toHaveBeenCalledOnce();
	});

	it('takes the length of the recording a piece has already, and is less sure of several', async () => {
		const link = (id: string) => `https://www.youtube.com/watch?v=${id}`;
		const rows = async (recording: string) => (await reviewCard(piece({ gaps: ['duration'], recording }), WORDS)).rows;
		expect(await rows(link('aaaaaaaaaaa'))).toMatchObject([{ field: 'duration', value: '3:20', sure: true }]);
		expect(await rows(`${link('aaaaaaaaaaa')} 1:00\n${link('bbbbbbbbbbb')}`)).toMatchObject([{ value: '4:20', sure: false }]);
		expect(sources.recordings).not.toHaveBeenCalled();
	});

	it('keeps the other suggestions when a source can’t be asked', async () => {
		sources.works.mockRejectedValue(new Error('offline'));
		const card = await reviewCard(piece({ gaps: ['genre', 'recording'] }), WORDS);
		expect(card.problems).toHaveLength(1);
		expect(card.recordings).toEqual([VIDEO]);
	});

	it('waits for tomorrow when today’s searches are used up, without calling it a problem', async () => {
		sources.recordings.mockRejectedValue(new NoSearchesLeftError());
		const card = await reviewCard(piece({ gaps: ['recording'] }), WORDS);
		expect(card).toMatchObject({ waits: true, problems: [] });
		expect(isEmpty(card)).toBe(true);
	});
});
