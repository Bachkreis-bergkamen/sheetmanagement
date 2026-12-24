import { noteFrequency } from '#lib/practice/audio.ts';
import type { Question } from '#lib/practice/drills/decks.ts';
import { profile } from '#lib/practice/drills/instruments.ts';
import { isArpeggio } from '#lib/practice/drills/scales.ts';
import { playArpeggio, playBar, playChord, playTone, triad } from '#lib/practice/drills/sound.ts';
import { midiOf, tonic } from '#lib/practice/drills/theory.ts';

/** A MIDI note's frequency with the member's A. */
export const frequencyOf = (midi: number, a4: number) => noteFrequency(((midi % 12) + 12) % 12, Math.floor(midi / 12) - 1, a4);

/**
 * What a question sounds like: the note as it sounds on the instrument; for a key its tonic
 * triad as an arpeggio (C major: C E G C); for an interval its two notes, one after the other
 * or together. How long each rings is `soundMs` in pace.ts. A rhythm has a bar of its own to
 * play in (TapRound's `hear`).
 */
export function playQuestion(q: Exclude<Question, { kind: 'rhythm' }>, a4: number) {
	const frequency = (midi: number) => frequencyOf(midi, a4);
	if (q.kind === 'keys') playArpeggio(triad(midiOf({ ...tonic(q.fifths, q.mode), octave: 4 }) % 12, q.mode).map(frequency));
	else if (q.kind === 'ear') {
		const notes = [midiOf(q.low), midiOf(q.low) + q.semitones].map(frequency);
		if (q.harmonic) playChord(notes);
		else playArpeggio(notes, 0.7);
	} else if (q.kind === 'chord') {
		// Broken first, then together: the third is easier to hear on its own.
		const notes = q.pitches.map((pitch) => frequency(midiOf(pitch)));
		playArpeggio(notes, 0.45);
		setTimeout(() => playChord(notes), 1600);
	} else if (q.kind === 'dict') playArpeggio(q.options[q.answer].map((pitch) => frequency(midiOf(pitch))), 0.6);
	else if (q.kind === 'pulse') void playBar({ bpm: q.bpm, countIn: 4, beats: 0 });
	else if (q.kind === 'tune') playChord([...q.tune.held.map((ratio) => frequency(q.tune.rootMidi) * ratio), frequency(q.tune.rootMidi) * 2 ** ((q.tune.targetMidi - q.tune.rootMidi + q.tune.pure / 100) / 12)]);
	else if (q.kind === 'scale') playArpeggio(q.item.midis.map(frequency), isArpeggio(q.item.type) ? 0.4 : 0.32);
	else if (q.kind === 'trans') playTone(frequency(midiOf(q.pitch) + (q.part ? q.part.semitones : profile(q.instrument).transposition)));
	else playTone(frequency(q.kind === 'play' ? q.midi : midiOf(q.pitch)));
}
