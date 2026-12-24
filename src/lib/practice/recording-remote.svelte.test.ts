import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordingRemote } from './recording-remote.svelte.ts';

/** A player that does what it's told; the test says what it reports. */
class FakePlayer extends RecordingRemote {
	sent: string[] = [];
	says = this.report.bind(this);
	protected sendSeek = (seconds: number) => void this.sent.push(`seek ${seconds}`);
	protected sendRate = (rate: number) => void this.sent.push(`rate ${rate}`);
	protected sendPlay = () => void this.sent.push('play');
}

const loop = { start: 60, end: 70 };

describe('RecordingRemote', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	it('goes back to the start at the loop’s end, again and again', () => {
		const player = new FakePlayer();
		player.says({ time: 60, playing: true });
		player.repeat(loop, false);
		vi.advanceTimersByTime(9900);
		expect(player.sent).toEqual([]);
		vi.advanceTimersByTime(200);
		expect(player.sent).toEqual(['seek 60']);
		vi.advanceTimersByTime(10_000);
		expect(player.sent).toEqual(['seek 60', 'seek 60']);
	});

	it('takes the speed into account', () => {
		const player = new FakePlayer();
		player.says({ time: 60, playing: true });
		player.setRate(0.5);
		player.repeat(loop, false);
		vi.advanceTimersByTime(19_900);
		expect(player.sent).toEqual(['rate 0.5']);
		vi.advanceTimersByTime(200);
		expect(player.sent).toEqual(['rate 0.5', 'seek 60']);
	});

	it('doesn’t jump twice for a late report from before the jump', () => {
		const player = new FakePlayer();
		player.says({ time: 69.9, playing: true });
		player.repeat(loop, false);
		vi.advanceTimersByTime(150);
		player.says({ time: 70.1 });
		vi.advanceTimersByTime(300);
		expect(player.sent).toEqual(['seek 60']);
	});

	it('waits while paused, and stops once the loop is off', () => {
		const player = new FakePlayer();
		player.says({ time: 65, playing: true });
		player.repeat(loop, false);
		player.says({ playing: false });
		vi.advanceTimersByTime(60_000);
		player.says({ playing: true });
		player.repeat(null);
		vi.advanceTimersByTime(60_000);
		expect(player.sent).toEqual([]);
	});

	it('plays a saved passage from its start', () => {
		const player = new FakePlayer();
		player.repeat(loop);
		expect(player.sent).toEqual(['seek 60', 'play']);
	});
});
