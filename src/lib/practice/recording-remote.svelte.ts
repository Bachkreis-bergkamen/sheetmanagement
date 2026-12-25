import { msToJump, type Loop } from './passages.ts';

/** Longest time between two reports that still counts as playing, in milliseconds. */
const MOST_BETWEEN = 1500;

/**
 * Speed and loop for a playing Hörbeispiel (#614), the same for a YouTube video and an audio
 * file. The player reports its time a few times a second; the jump back is timed in between.
 */
export abstract class RecordingRemote {
	time = $state(0);
	rate = $state(1);
	playing = $state(false);
	loop = $state<Loop | null>(null);
	#timer: ReturnType<typeof setTimeout> | undefined;
	/** After a jump the player may still report where it was: until then its time isn't looked at. */
	#settled = 0;
	/** When `time` was set, for the time in between reports. */
	#timed = 0;

	protected abstract sendSeek(seconds: number): void;
	protected abstract sendRate(rate: number): void;
	protected abstract sendPlay(): void;

	/** Where the recording is right now: the last time heard, and what has played since. */
	position(): number {
		if (!this.playing) return this.time;
		// A player that stalls says nothing: then the time stands still too.
		const since = Math.min(performance.now() - this.#timed, MOST_BETWEEN) / 1000;
		return Math.min(this.time + since * this.rate, this.loop && this.time < this.loop.end ? this.loop.end : Infinity);
	}

	#set(time: number) {
		this.time = time;
		this.#timed = performance.now();
	}

	setRate(rate: number) {
		this.#set(this.position());
		this.rate = rate;
		this.sendRate(rate);
		this.#plan();
	}

	/** Repeats the stretch from its start, playing; null plays on without a loop. */
	repeat(loop: Loop | null, jump = true) {
		this.loop = loop;
		clearTimeout(this.#timer);
		if (loop && jump) {
			this.#jump(loop.start);
			this.sendPlay();
		} else this.#plan();
	}

	/** Plays on from here, without a loop. */
	playFrom(seconds: number) {
		this.loop = null;
		this.#jump(seconds);
		this.sendPlay();
	}

	/** What the player says; only what it mentions changes. */
	protected report({ time, rate, playing }: { time?: number; rate?: number; playing?: boolean }) {
		// Speed or play changed: what played until now counted at the old one.
		if ((rate && rate !== this.rate) || (playing !== undefined && playing !== this.playing)) this.#set(this.position());
		if (rate) this.rate = rate;
		if (playing !== undefined) this.playing = playing;
		if (Date.now() < this.#settled) return;
		if (time !== undefined) this.#set(time);
		this.#plan();
	}

	#jump(to: number) {
		this.#set(to);
		this.#settled = Date.now() + 700;
		this.sendSeek(to);
		this.#plan();
	}

	/** Times the way back to the loop's start; each report corrects it. */
	#plan() {
		clearTimeout(this.#timer);
		const loop = this.loop;
		if (!loop || !this.playing) return;
		this.#timer = setTimeout(() => this.#jump(loop.start), msToJump(this.time, loop, this.rate));
	}

	destroy() {
		clearTimeout(this.#timer);
	}
}

/** An audio file from the piece's folder. */
export class AudioRemote extends RecordingRemote {
	#audio: HTMLAudioElement;
	#listener = new AbortController();

	constructor(audio: HTMLAudioElement) {
		super();
		this.#audio = audio;
		const update = () => this.report({ time: audio.currentTime, rate: audio.playbackRate, playing: !audio.paused });
		for (const event of ['timeupdate', 'play', 'pause', 'seeked', 'ratechange']) audio.addEventListener(event, update, { signal: this.#listener.signal });
		// A loop to the very end: the file stops there before the jump.
		audio.addEventListener('ended', () => this.loop && this.repeat(this.loop), { signal: this.#listener.signal });
		update();
	}

	protected sendSeek(seconds: number) {
		this.#audio.currentTime = seconds;
	}
	protected sendRate(rate: number) {
		this.#audio.playbackRate = rate;
	}
	protected sendPlay() {
		void this.#audio.play().catch(() => {});
	}
	override destroy() {
		super.destroy();
		this.#listener.abort();
	}
}

const YOUTUBE = 'https://www.youtube-nocookie.com';
/** YouTube's player states. */
const ENDED = 0;
const PLAYING = 1;

/**
 * The embedded YouTube player, told what to do by messages. YouTube's own script for this
 * (iframe_api) only wraps the same messages, and would have to be allowed to run in the app's
 * page (script-src); like this the Content Security Policy stays as it is.
 */
export class YoutubeRemote extends RecordingRemote {
	#frame: HTMLIFrameElement;
	#listener = new AbortController();
	#hello: ReturnType<typeof setInterval>;
	/** The player told its time, so it hears the app too. */
	#connected = false;
	/** The speed asked for before that, to ask for again. */
	#asked: number | undefined;

	constructor(frame: HTMLIFrameElement) {
		super();
		this.#frame = frame;
		addEventListener('message', (event) => this.#receive(event), { signal: this.#listener.signal });
		// The player only answers once it has loaded: ask until it does.
		const hello = () => this.#send({ event: 'listening' });
		this.#hello = setInterval(hello, 400);
		hello();
	}

	#send(message: Record<string, unknown>) {
		this.#frame.contentWindow?.postMessage(JSON.stringify({ ...message, id: 1, channel: 'widget' }), YOUTUBE);
	}
	#command(func: string, ...args: unknown[]) {
		this.#send({ event: 'command', func, args });
	}

	#receive(event: MessageEvent) {
		if (event.origin !== YOUTUBE || event.source !== this.#frame.contentWindow || typeof event.data !== 'string') return;
		let info: { currentTime?: unknown; playbackRate?: unknown; playerState?: unknown } | undefined;
		try {
			info = JSON.parse(event.data)?.info;
		} catch {
			return;
		}
		if (!info || typeof info !== 'object') return;
		const { currentTime, playbackRate, playerState } = info;
		// Only then is it listening: an answer to a command alone can come earlier.
		if (!this.#connected && typeof currentTime === 'number') {
			this.#connected = true;
			clearInterval(this.#hello);
			if (this.#asked && this.#asked !== playbackRate) {
				this.sendRate(this.#asked);
				return;
			}
		}
		this.report({
			...(typeof currentTime === 'number' ? { time: currentTime } : {}),
			...(typeof playbackRate === 'number' ? { rate: playbackRate } : {}),
			...(typeof playerState === 'number' ? { playing: playerState === PLAYING } : {})
		});
		if (playerState === ENDED && this.loop) this.repeat(this.loop);
	}

	protected sendSeek(seconds: number) {
		this.#command('seekTo', seconds, true);
	}
	protected sendRate(rate: number) {
		if (!this.#connected) this.#asked = rate;
		this.#command('setPlaybackRate', rate);
	}
	protected sendPlay() {
		this.#command('playVideo');
	}
	override destroy() {
		super.destroy();
		clearInterval(this.#hello);
		this.#listener.abort();
	}
}
