/** The cat at the practice tree: what it says when tapped, made by the browser, so there's no sound file to load. */

export interface Meow {
	/** Which line of `t.practiceCat.says` goes with it. */
	line: number;
	/** Pitch in Hz at the start, the top and the end, and how long it takes in seconds. */
	pitch: [number, number, number];
	seconds: number;
	/** A purr trembles; a meow doesn't. */
	purr?: true;
}

export const MEOWS: readonly Meow[] = [
	{ line: 0, pitch: [480, 760, 420], seconds: 0.55 },
	{ line: 1, pitch: [620, 900, 700], seconds: 0.3 },
	{ line: 2, pitch: [400, 640, 300], seconds: 0.85 },
	{ line: 3, pitch: [62, 66, 60], seconds: 1.4, purr: true }
];

/** One after the other, and the purr only after a few taps: it has to be earned. */
export const meowAt = (taps: number): Meow => MEOWS[taps % MEOWS.length];

/** Plays it; silent where the browser has no sound. */
export function playMeow({ pitch: [start, top, end], seconds, purr }: Meow): void {
	if (typeof AudioContext === 'undefined') return;
	const context = new AudioContext();
	const now = context.currentTime;
	const voice = context.createOscillator();
	voice.type = 'sawtooth';
	voice.frequency.setValueAtTime(start, now);
	voice.frequency.linearRampToValueAtTime(top, now + seconds * 0.35);
	voice.frequency.linearRampToValueAtTime(end, now + seconds);
	// The mouth opens and closes: "mi-a-u".
	const mouth = context.createBiquadFilter();
	mouth.type = purr ? 'lowpass' : 'bandpass';
	mouth.Q.value = purr ? 0.7 : 2.5;
	mouth.frequency.setValueAtTime(purr ? 260 : 900, now);
	mouth.frequency.linearRampToValueAtTime(purr ? 320 : 1900, now + seconds * 0.4);
	mouth.frequency.linearRampToValueAtTime(purr ? 240 : 700, now + seconds);
	const loud = context.createGain();
	loud.gain.setValueAtTime(0, now);
	loud.gain.linearRampToValueAtTime(purr ? 0.22 : 0.16, now + 0.06);
	loud.gain.setValueAtTime(purr ? 0.22 : 0.16, now + seconds * 0.6);
	loud.gain.linearRampToValueAtTime(0, now + seconds);
	voice.connect(mouth).connect(loud).connect(context.destination);
	if (purr) {
		const tremble = context.createOscillator();
		const depth = context.createGain();
		tremble.frequency.value = 24;
		depth.gain.value = 0.12;
		tremble.connect(depth).connect(loud.gain);
		tremble.start(now);
		tremble.stop(now + seconds);
	}
	voice.onended = () => void context.close().catch(() => {});
	voice.start(now);
	voice.stop(now + seconds);
}
