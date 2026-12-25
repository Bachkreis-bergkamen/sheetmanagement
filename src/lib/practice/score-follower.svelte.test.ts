import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordingRemote } from './recording-remote.svelte.ts';
import { ScoreFollower } from './score-follower.svelte.ts';

class FakePlayer extends RecordingRemote {
	sent: string[] = [];
	says = this.report.bind(this);
	protected sendSeek = (seconds: number) => void this.sent.push(`seek ${seconds}`);
	protected sendRate = () => {};
	protected sendPlay = () => void this.sent.push('play');
}

const line = (n: number) => ({ x0: 0.2, x1: 0.8, y0: n / 10, y1: n / 10 + 0.05 });
const cue = (at: number, page: number, n: number) => ({ at, page, ...line(n) });
const follow = { cues: [cue(5, 1, 1), cue(15, 2, 1)], end: 30 };
const answer = (status: number) => vi.fn<typeof fetch>(async () => new Response(null, { status }));

/** A follower tapping lines to a player that plays. */
async function tapping() {
	const follower = new ScoreFollower();
	const player = new FakePlayer();
	follower.open('viola', {});
	follower.start(player, 'video', 0);
	player.says({ playing: true });
	follower.need(1, async () => [line(1), line(2)]);
	follower.need(2, async () => [line(1)]);
	await vi.advanceTimersByTimeAsync(1000);
	return { follower, player };
}
const at = (player: FakePlayer, time: number) => {
	vi.advanceTimersByTime(1000);
	player.says({ time });
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('ScoreFollower', () => {
	it('follows the player that plays, and turns the page a moment ahead', () => {
		const follower = new ScoreFollower();
		const player = new FakePlayer();
		follower.open('viola', { video: follow });
		follower.use(player, 'video');
		follower.time = 10;
		expect(follower.bar).toMatchObject({ index: 0, x: 0.5 });
		expect(follower.page).toBe(1);
		follower.time = 14.8;
		expect(follower.bar?.index).toBe(0);
		expect(follower.page).toBe(2);
		follower.show(false);
		expect(follower.bar).toBeNull();
		expect(follower.page).toBeNull();
	});

	it('has no bar for a recording nobody tapped', () => {
		const follower = new ScoreFollower();
		follower.open('viola', { video: follow });
		follower.use(new FakePlayer(), 'other');
		follower.time = 10;
		expect(follower.bar).toBeNull();
	});

	it('keeps the tapped lines for everyone, and shows the bar at once', async () => {
		const fetched = answer(204);
		vi.stubGlobal('fetch', fetched);
		const { follower, player } = await tapping();
		expect(player.sent).toEqual(['seek 0', 'play']);
		at(player, 5);
		follower.tapAt(1, 0.12);
		expect(follower.next(1, 2)).toEqual({ page: 1, line: line(2) });
		at(player, 12);
		follower.tapAt(1, 0.22);
		at(player, 20);
		expect(await follower.finish()).toBe('saved');
		const sent = JSON.parse(fetched.mock.calls[0][1]!.body as string);
		expect(sent).toEqual({ file: 'viola', recording: 'video', follow: { cues: [cue(5, 1, 1), cue(12, 1, 2)], end: 20 } });
		expect(follower.tapping).toBe(false);
		expect(follower.follow?.cues).toHaveLength(2);
	});

	it('counts from when the finger went down, not when it lifted', async () => {
		const { follower, player } = await tapping();
		at(player, 5);
		follower.press();
		vi.advanceTimersByTime(300);
		follower.tapAt(1, 0.12);
		expect(follower.taps?.[0].at).toBeCloseTo(5);
	});

	it('takes the last line back and plays from a little before it', async () => {
		const { follower, player } = await tapping();
		at(player, 5);
		follower.tapAt(1, 0.12);
		at(player, 12);
		follower.tapAt(1, 0.22);
		follower.undo();
		expect(follower.taps).toHaveLength(1);
		expect(player.sent.slice(-2)).toEqual(['seek 7', 'play']);
	});

	it('keeps the taps and the end when saving fails, to try again', async () => {
		vi.stubGlobal('fetch', answer(503));
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { follower, player } = await tapping();
		at(player, 5);
		follower.tapAt(1, 0.12);
		at(player, 9);
		expect(await follower.finish()).toBe('failed');
		expect(follower.taps).toHaveLength(1);
		const again = answer(204);
		vi.stubGlobal('fetch', again);
		at(player, 60);
		expect(await follower.finish()).toBe('saved');
		expect(JSON.parse(again.mock.calls[0][1]!.body as string).follow.end).toBe(9);
	});

	it('stops tapping when another part opens', async () => {
		const { follower } = await tapping();
		follower.open('horn', {});
		expect(follower.tapping).toBe(false);
		expect(follower.lines).toEqual({});
	});
});
