import { describe, expect, it, vi } from 'vitest';

vi.mock('./env.ts', () => ({ appEnv: () => ({ YOUTUBE_API_KEY: 'key' }), isDemo: () => false, runInBackground: () => {} }));

const { parseIsoDuration, searchVideos, YoutubeSpentError } = await import('./youtube.ts');

describe('parseIsoDuration', () => {
	it('reads YouTube durations', () => {
		expect(parseIsoDuration('PT8M30S')).toBe(510);
		expect(parseIsoDuration('PT1H2M')).toBe(3720);
		expect(parseIsoDuration('PT45S')).toBe(45);
		expect(parseIsoDuration('P1DT1S')).toBe(86401);
	});

	it('has no length for live streams and nonsense', () => {
		expect(parseIsoDuration('P0D')).toBeUndefined();
		expect(parseIsoDuration('8:30')).toBeUndefined();
	});
});

describe('searching recordings', () => {
	const answers = (...bodies: [unknown, number?][]) => {
		const asked: URL[] = [];
		const fetchImpl = (async (input: RequestInfo | URL) => {
			asked.push(new URL(String(input)));
			const [body, status = 200] = bodies[asked.length - 1];
			return new Response(JSON.stringify(body), { status });
		}) as typeof fetch;
		return { asked, fetchImpl };
	};

	it('gives name, channel and length in the search’s order, without what has no length', async () => {
		const { asked, fetchImpl } = answers(
			[{ items: [{ id: { videoId: 'b' } }, { id: { videoId: 'a' } }, { id: { videoId: 'live' } }] }],
			[{ items: [
				{ id: 'a', snippet: { title: 'Zwei', channelTitle: 'K' }, contentDetails: { duration: 'PT2M' } },
				{ id: 'b', snippet: { title: 'Eins', channelTitle: 'K' }, contentDetails: { duration: 'PT1M' } },
				{ id: 'live', snippet: { title: 'Live', channelTitle: 'K' }, contentDetails: { duration: 'P0D' } }
			] }]
		);
		expect(await searchVideos('Finlandia Sibelius', fetchImpl)).toEqual([
			{ id: 'b', title: 'Eins', channel: 'K', seconds: 60 },
			{ id: 'a', title: 'Zwei', channel: 'K', seconds: 120 }
		]);
		expect(asked.map((url) => url.pathname)).toEqual(['/youtube/v3/search', '/youtube/v3/videos']);
		expect(asked[0].searchParams.get('q')).toBe('Finlandia Sibelius');
	});

	it('asks for no lengths when nothing was found', async () => {
		expect(await searchVideos('x', answers([{ items: [] }]).fetchImpl)).toEqual([]);
	});

	it('tells a used-up day from a refusal', async () => {
		const refused = (reason: string, status = 403) => searchVideos('x', answers([{ error: { errors: [{ reason }] } }, status]).fetchImpl);
		await expect(refused('quotaExceeded')).rejects.toBeInstanceOf(YoutubeSpentError);
		await expect(refused('rateLimitExceeded', 429)).rejects.toBeInstanceOf(YoutubeSpentError);
		await expect(refused('accessNotConfigured')).rejects.toThrow('403');
	});
});
