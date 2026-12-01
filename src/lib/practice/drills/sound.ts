import { readLocalJson } from '#lib/local-storage.ts';
import { detectPitch, DRONE_HARMONICS } from '#lib/practice/audio.ts';

/**
 * Sound for the drills, all in the browser: a short tone for each note (sound before symbol),
 * and the microphone's pitch for "play the note". As with the tuner, nothing is recorded or sent,
 * and the microphone is on only while a note is being listened for.
 */

let output: AudioContext | null = null;

/** A plucked-string-like tone of `frequency` Hz, about a second long. Call it on a tap: phones start audio only then. */
export function playTone(frequency: number, seconds = 1.1) {
	try {
		output ??= new AudioContext();
		const audio = output;
		audio.resume().catch(() => {});
		const wave = audio.createPeriodicWave(new Float32Array(DRONE_HARMONICS.length + 1), new Float32Array([0, ...DRONE_HARMONICS]));
		const oscillator = audio.createOscillator();
		oscillator.setPeriodicWave(wave);
		oscillator.frequency.value = frequency;
		const gain = audio.createGain();
		const now = audio.currentTime;
		gain.gain.setValueAtTime(0, now);
		gain.gain.linearRampToValueAtTime(0.22, now + 0.02);
		gain.gain.setTargetAtTime(0, now + 0.08, seconds / 4);
		oscillator.connect(gain).connect(audio.destination);
		oscillator.start(now);
		oscillator.stop(now + seconds * 1.5);
	} catch {
		// No audio in this browser: the drills work silently.
	}
}

/** Notes together, as for an interval heard in harmony. */
export function playChord(frequencies: number[]) {
	for (const frequency of frequencies) playTone(frequency, 1.6);
}

/** Notes one after another, the last one held: a broken chord. */
export function playArpeggio(frequencies: number[], gap = 0.22) {
	frequencies.forEach((frequency, i) => setTimeout(() => playTone(frequency, i === frequencies.length - 1 ? 1.6 : 1.1), i * gap * 1000));
}

/**
 * The MIDI notes of a key's tonic triad as an arpeggio, root to octave (C major: C E G C), the
 * root between G3 and F♯4 so it sits in the middle of the range.
 */
export function triad(rootPitchClass: number, mode: 'major' | 'minor'): number[] {
	const root = 55 + ((((rootPitchClass - 7) % 12) + 12) % 12);
	return [root, root + (mode === 'major' ? 4 : 3), root + 7, root + 12];
}

export type MicProblem = 'insecure' | 'noMic';

/**
 * When the metronome's clicks (and a rhythm's tocks) are heard, on the clock of `performance.now()`:
 * the microphone hears them through the speaker, and the detector reads them as high notes.
 */
let clicks: number[] = [];
/** A reading this long after a click may still hold it: the analysed window, the click's ring, the microphone's delay. */
const CLICK_AFTER_MS = 150;
const CLICK_BEFORE_MS = 15;

/** Whether a reading taken at `time` may have heard a click. */
export function nearClick(time: number, times: readonly number[] = clicks): boolean {
	return times.some((click) => time >= click - CLICK_BEFORE_MS && time <= click + CLICK_AFTER_MS);
}

/**
 * A reading that may be a click is let through only when it continues the note already
 * sounding (within half a semitone): a held note goes on, a click doesn't become one.
 */
export function clickFilter(times: () => readonly number[] = () => clicks) {
	let last: number | null = null;
	return (frequency: number | null, time: number): boolean => {
		if (nearClick(time, times()) && !(frequency && last && Math.abs(12 * Math.log2(frequency / last)) < 0.5)) return false;
		last = frequency;
		return true;
	};
}

/**
 * The microphone was on once on this visit: the member allowed it and tapped for it, so the
 * next question, step or take may turn it on again by itself ("Automatisch weiter").
 */
let micAllowed = false;
export const micWasOn = () => micAllowed;

/**
 * Listen to the microphone: `onReading` gets a frequency (or null in silence) about twelve times
 * a second. Resolves to a function that stops listening; rejects with a MicProblem.
 */
export async function listenToPitch(onReading: (frequency: number | null, time: number) => void): Promise<() => void> {
	if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw 'insecure' satisfies MicProblem;
	// Made on the tap itself (see Tuner.svelte): asking for the microphone takes longer than phones allow.
	const context = new AudioContext();
	const resumed = context.resume().catch(() => {});
	let stream: MediaStream;
	try {
		stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
	} catch {
		context.close().catch(() => {});
		throw 'noMic' satisfies MicProblem;
	}
	await resumed;
	micAllowed = true;
	const analyser = context.createAnalyser();
	analyser.fftSize = 4096;
	context.createMediaStreamSource(stream).connect(analyser);
	// Safari only runs a graph that ends in the speakers: through a gain of 0.
	const mute = context.createGain();
	mute.gain.value = 0;
	analyser.connect(mute).connect(context.destination);
	const buffer = new Float32Array(analyser.fftSize);
	const step = context.sampleRate > 30_000 ? 2 : 1;
	const samples = new Float32Array(buffer.length / step);
	const rate = context.sampleRate / step;
	const filter = clickFilter();
	const timer = setInterval(() => {
		if (context.state !== 'running') {
			context.resume().catch(() => {});
			return;
		}
		analyser.getFloatTimeDomainData(buffer);
		for (let i = 0; i < samples.length; i++) samples[i] = buffer[i * step];
		const frequency = detectPitch(samples, rate);
		const time = performance.now();
		// The metronome through the speaker isn't the player: such a reading is skipped, not read as silence.
		if (filter(frequency, time)) onReading(frequency, time);
	}, 80);
	return () => {
		clearInterval(timer);
		stream.getTracks().forEach((track) => track.stop());
		context.close().catch(() => {});
	};
}

/** The concert A the tuner was last set to in this browser, 440 Hz if none. */
export function rememberedA4(): number {
	const a4 = (readLocalJson('tuner') as { a4?: unknown } | null | undefined)?.a4;
	return typeof a4 === 'number' && a4 >= 415 && a4 <= 466 ? a4 : 440;
}

/** A short percussive sound at `time` on the audio clock: a click for the beat, a lower "tock" for a rhythm's note. */
function strike(audio: AudioContext, time: number, frequency: number, volume: number, decay: number, nodes: AudioScheduledSourceNode[]) {
	const oscillator = audio.createOscillator();
	oscillator.type = 'triangle';
	oscillator.frequency.value = frequency;
	const gain = audio.createGain();
	gain.gain.setValueAtTime(0, time);
	gain.gain.linearRampToValueAtTime(volume, time + 0.002);
	gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);
	oscillator.connect(gain).connect(audio.destination);
	oscillator.start(time);
	oscillator.stop(time + decay + 0.02);
	nodes.push(oscillator);
}

/** A held note of the second voice, in the drone's warm tone, softer than the click. */
function sustain(audio: AudioContext, time: number, frequency: number, seconds: number, nodes: AudioScheduledSourceNode[]) {
	const wave = audio.createPeriodicWave(new Float32Array(DRONE_HARMONICS.length + 1), new Float32Array([0, ...DRONE_HARMONICS]));
	const oscillator = audio.createOscillator();
	oscillator.setPeriodicWave(wave);
	oscillator.frequency.value = frequency;
	const gain = audio.createGain();
	const end = time + Math.max(0.2, seconds - 0.05);
	gain.gain.setValueAtTime(0, time);
	gain.gain.linearRampToValueAtTime(0.16, time + 0.03);
	gain.gain.setTargetAtTime(0.1, time + 0.1, 0.3);
	gain.gain.setTargetAtTime(0, end, 0.05);
	oscillator.connect(gain).connect(audio.destination);
	oscillator.start(time);
	oscillator.stop(end + 0.4);
	nodes.push(oscillator);
}

/** How far the output's timestamp may be from the page's and the audio's own clock and still be believed. */
const STAMP_SLACK_MS = 500;

/**
 * When `downbeat` (on the audio clock) is heard, on the clock of `performance.now()`: by the
 * output's own timestamp where it is believable (it includes the delay to the speaker), else now
 * plus the reported output latency. Safari on iPhone and iPad reports timestamps on another
 * clock, or zeros (#363); taken as they come, no tap would ever be near a click.
 */
export function barStart(downbeat: number, now: number, currentTime: number, latency: number, stamp?: AudioTimestamp): number {
	const { performanceTime, contextTime } = stamp ?? {};
	if (performanceTime && contextTime !== undefined && Math.abs(performanceTime - now) < STAMP_SLACK_MS && Math.abs(contextTime - currentTime) * 1000 < STAMP_SLACK_MS)
		return performanceTime + (downbeat - contextTime) * 1000;
	return now + (downbeat - currentTime + latency) * 1000;
}

/**
 * When a tap happened, on the clock of `performance.now()`: the event's own timestamp, which is
 * taken before the page gets to handle it, unless it is on another clock, as in Safari on iPhone
 * and iPad after the device has slept (#363); then the time it is handled.
 */
export function tapTime(timeStamp: number, now: number): number {
	return timeStamp <= now + 5 && now - timeStamp < STAMP_SLACK_MS ? timeStamp : now;
}

export interface PlayedBar {
	/** When the first beat after the count-in is heard, on the clock of `performance.now()` and events' `timeStamp`. */
	start: number;
	stop: () => void;
}

/**
 * A count-in of `countIn` beats (the first accented), then `beats` more beats of quieter clicks,
 * with `notes` (milliseconds from the first beat after the count-in) played as a lower sound: a
 * rhythm to hear, or (without notes) a bar to tap into. Scheduled on the audio clock, so it
 * stays exact however busy the page is. Null without audio.
 */
export async function playBar({
	bpm,
	countIn,
	beats,
	notes = [],
	meter = 4,
	voices = [],
	loudness
}: {
	bpm: number;
	countIn: number;
	beats: number;
	notes?: number[];
	/** Beats in a bar, for the accent on each first beat. */
	meter?: number;
	/** A second voice to play along with: each `frequency` from `at` ms after the first beat for `seconds`. */
	voices?: { frequency: number; at: number; seconds: number }[];
	/** Each click's loudness by its beat (count-in included), 0 to 1, as loud as the count-in at 1: a metronome that fades out. */
	loudness?: (beat: number) => number;
}): Promise<PlayedBar | null> {
	try {
		output ??= new AudioContext();
		const audio = output;
		if (audio.state !== 'running') await audio.resume();
		const beat = 60 / bpm;
		const first = audio.currentTime + 0.15;
		const downbeat = first + countIn * beat;
		const nodes: AudioScheduledSourceNode[] = [];
		for (let i = 0; i < countIn + beats; i++) {
			const counting = i < countIn;
			const volume = loudness ? 0.32 * loudness(i) : counting ? 0.32 : 0.12;
			if (volume > 0) strike(audio, first + i * beat, i % meter === 0 ? 1760 : 1320, volume, 0.04, nodes);
		}
		for (const note of notes) strike(audio, downbeat + note / 1000, 660, 0.4, 0.12, nodes);
		for (const voice of voices) sustain(audio, downbeat + voice.at / 1000, voice.frequency, voice.seconds, nodes);
		const start = barStart(downbeat, performance.now(), audio.currentTime, audio.outputLatency || audio.baseLatency || 0, audio.getOutputTimestamp?.());
		// When each click and tock is heard, so the microphone can leave them out.
		const heard = [...Array.from({ length: countIn + beats }, (_, i) => start + (i - countIn) * beat * 1000), ...notes.map((note) => start + note)];
		const now = performance.now();
		clicks = [...clicks.filter((time) => time > now - 1000), ...heard];
		return {
			start,
			stop: () => {
				const stopped = performance.now();
				clicks = clicks.filter((time) => time <= stopped || !heard.includes(time));
				nodes.forEach((node) => {
					try {
						node.stop();
					} catch {
						// Already stopped.
					}
				});
			}
		};
	} catch {
		return null;
	}
}

/**
 * A drone held under a scale (#315): the tonic, and with `fifth` its fifth above, in the tuner's
 * warm tone. Intonation is heard against it, so the ear does the work. Fades in; the returned
 * function fades it out.
 */
export function startDrone(frequency: number, fifth = false): () => void {
	return startChord(fifth ? [frequency, frequency * 1.5] : [frequency]);
}

/**
 * A chord held in just intonation (#315): `frequencies` as the ratios of pure intervals give
 * them, so a note tuned into it sounds still, without beating. Fades in; the returned function
 * fades it out.
 */
export function startChord(frequencies: number[]): () => void {
	try {
		output ??= new AudioContext();
		const audio = output;
		audio.resume().catch(() => {});
		const wave = audio.createPeriodicWave(new Float32Array(DRONE_HARMONICS.length + 1), new Float32Array([0, ...DRONE_HARMONICS]));
		const master = audio.createGain();
		const now = audio.currentTime;
		master.gain.setValueAtTime(0, now);
		master.gain.linearRampToValueAtTime(0.12, now + 0.5);
		master.connect(audio.destination);
		const oscillators = frequencies.map((frequency, i) => {
			const oscillator = audio.createOscillator();
			oscillator.setPeriodicWave(wave);
			oscillator.frequency.value = frequency;
			const level = audio.createGain();
			level.gain.value = i ? 0.6 : 1;
			oscillator.connect(level).connect(master);
			oscillator.start(now);
			return oscillator;
		});
		return () => {
			const end = audio.currentTime;
			master.gain.cancelScheduledValues(end);
			master.gain.setTargetAtTime(0, end, 0.12);
			oscillators.forEach((oscillator) => oscillator.stop(end + 0.8));
		};
	} catch {
		return () => {};
	}
}

/** Notes one after another as written: each `frequency` from `at` seconds for `seconds`. Returns a stop. */
export function playMelody(notes: { frequency: number; at: number; seconds: number }[]): () => void {
	const timers = notes.map((note) => setTimeout(() => playTone(note.frequency, Math.max(0.35, note.seconds)), note.at * 1000));
	return () => timers.forEach(clearTimeout);
}
