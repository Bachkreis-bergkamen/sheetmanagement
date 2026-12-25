import type { MusicLine } from '#lib/music/staff-lines.ts';
import { readLocal, writeLocal } from '#lib/local-storage.ts';
import { barAt, lineAfter, lineAt, MIN_STEP, withCue, type Cue, type Follow } from './follow.ts';
import type { RecordingRemote } from './recording-remote.svelte.ts';

/** localStorage: "off" when the member doesn't want the bar. */
export const SHOW_KEY = 'score-follow';
/** The page turns this many seconds before its first line, so it is there as the line begins. */
const TURN_AHEAD = 0.5;
/** Taking a line back starts the music this long before it. */
const REWIND = 5;

export type Saved = 'saved' | 'failed';

/**
 * The bar that follows the playing Hörbeispiel through the part, and the tapping that teaches it
 * where the lines are (follow.ts). It ties the player in the tools (PassageLoop) to the page
 * (PracticeScore): both get this one object from the practice page.
 */
export class ScoreFollower {
	/** The player heard now, and what its follow is kept under. */
	remote = $state.raw<RecordingRemote | null>(null);
	recording = $state('');
	follows = $state.raw<Record<string, Follow>>({});
	shown = $state(true);
	/** The lines tapped so far; null when nobody is tapping. */
	taps = $state.raw<Cue[] | null>(null);
	saving = $state(false);
	/** The recording's time, as the bar shows it. */
	time = $state(0);
	/** The lines found on each page, once read. */
	lines = $state.raw<Record<number, MusicLine[]>>({});
	#file = '';
	#reading = new Set<number>();
	/** Where the recording was as the finger went down: a click comes only when it lifts. */
	#pressed: { at: number; when: number } | null = null;
	/** Where the last line ends, set by the first "finish": trying again after a failure keeps it. */
	#end: number | null = null;

	readonly follow = $derived(this.follows[this.recording] ?? null);
	readonly tapping = $derived(this.taps !== null);
	readonly bar = $derived(this.shown && !this.tapping && this.remote && this.follow ? barAt(this.follow, this.time) : null);
	/** The line now, as playing or as tapped last. */
	readonly line = $derived(this.taps ? (this.taps[this.taps.length - 1] ?? null) : (this.bar?.cue ?? null));
	/** The page to show; it changes only when the music goes on to another. */
	readonly page = $derived.by(() => {
		if (this.taps || !this.bar || !this.follow) return this.line?.page ?? null;
		const next = this.follow.cues[this.bar.index + 1];
		return next && next.at - this.time <= TURN_AHEAD * (this.remote?.rate ?? 1) ? next.page : this.bar.cue.page;
	});

	/** The part shown, with what was tapped for it. */
	open(file: string, follows: Record<string, Follow>) {
		this.follows = follows;
		if (file === this.#file) return;
		this.#file = file;
		this.lines = {};
		this.#reading.clear();
		this.cancel();
		this.shown = readLocal(SHOW_KEY) !== 'off';
	}

	show(on: boolean) {
		this.shown = on;
		writeLocal(SHOW_KEY, on ? null : 'off');
	}

	/** This player is the one heard. While tapping, it stays the one tapped to. */
	use(remote: RecordingRemote, recording: string) {
		if (this.tapping && remote !== this.remote) return;
		this.remote = remote;
		this.recording = recording;
	}
	release(remote: RecordingRemote) {
		if (this.remote !== remote) return;
		this.cancel();
		this.remote = null;
	}

	/** Keeps `time` in step with the player, each frame while it plays; call it from an effect and return what it returns. */
	run(): (() => void) | undefined {
		const remote = this.remote;
		if (!remote) return;
		// Paused, or moved while paused: once is enough.
		if (!remote.playing) return void (this.time = remote.time);
		let frame = 0;
		const step = () => {
			this.time = remote.position();
			frame = requestAnimationFrame(step);
		};
		step();
		return () => cancelAnimationFrame(frame);
	}

	/** Reads a page's lines once; one that can't be read has none. */
	need(page: number, read: (page: number) => Promise<MusicLine[]>) {
		if (this.#reading.has(page)) return;
		this.#reading.add(page);
		const file = this.#file;
		void read(page)
			.catch((cause) => (console.error('Reading the lines failed:', cause), []))
			.then((lines) => {
				if (file === this.#file) this.lines = { ...this.lines, [page]: lines };
			});
	}

	/** Starts tapping, with the recording from `from`. */
	start(remote: RecordingRemote, recording: string, from: number) {
		this.taps = null;
		this.use(remote, recording);
		this.taps = [];
		this.#end = null;
		remote.playFrom(from);
	}

	/** A finger or key goes down: what a tap counts from. */
	press() {
		if (this.remote) this.#pressed = { at: this.remote.position(), when: performance.now() };
	}

	#now() {
		const pressed = this.#pressed;
		this.#pressed = null;
		return pressed && performance.now() - pressed.when < 1000 ? pressed.at : (this.remote?.position() ?? 0);
	}

	/** This line begins now. */
	tap(page: number, line: MusicLine) {
		if (!this.taps || this.saving) return;
		this.#end = null;
		this.taps = withCue(this.taps, { ...line, page, at: this.#now() });
	}
	/** The line at this height of the page begins now. */
	tapAt(page: number, y: number) {
		this.tap(page, lineAt(this.lines[page] ?? [], y));
	}

	/** The line after the last one tapped, or the first from page `from` (see lineAfter). */
	next(from: number, pages: number) {
		return this.taps && lineAfter(this.taps[this.taps.length - 1] ?? null, from, pages, (page) => this.lines[page]);
	}

	/** The last line was wrong: it goes, and the music starts a little before it. */
	undo() {
		const last = this.taps?.[this.taps.length - 1];
		if (!last || this.saving) return;
		this.taps = this.taps!.slice(0, -1);
		this.#end = null;
		this.remote?.playFrom(Math.max(0, last.at - REWIND));
	}

	cancel() {
		this.taps = null;
		this.#end = null;
	}

	/** The last line ends now: kept for everyone. After a failure the taps stay, to try again. */
	async finish(): Promise<Saved | null> {
		const taps = this.taps;
		if (!taps?.length || this.saving) return null;
		this.#end ??= Math.max(this.#now(), taps[taps.length - 1].at + MIN_STEP);
		const [file, recording, follow] = [this.#file, this.recording, { cues: taps, end: this.#end }];
		this.saving = true;
		try {
			const response = await fetch('/api/ueben/balken', {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ file, recording, follow })
			});
			if (!response.ok) return 'failed';
			if (file === this.#file) {
				this.follows = { ...this.follows, [recording]: follow };
				this.cancel();
				this.show(true);
			}
			return 'saved';
		} catch {
			return 'failed';
		} finally {
			this.saving = false;
		}
	}
}
