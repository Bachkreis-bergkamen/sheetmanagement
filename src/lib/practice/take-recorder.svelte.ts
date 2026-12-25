import { TAKE_BITS_PER_SECOND, TAKE_MAX_SECONDS } from './takes.ts';

/** What plays on most devices first: iPhones play MP4 of any age, WebM only since iOS 18.4. */
const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

export type RecorderProblem = 'insecure' | 'noMic' | 'failed';

/**
 * Records one passage with the device's microphone (#666). Nothing leaves the device here: the
 * recording is listened to first, and only sharing it sends it.
 */
export class TakeRecorder {
	state = $state<'idle' | 'starting' | 'recording' | 'done'>('idle');
	seconds = $state(0);
	problem = $state<RecorderProblem | null>(null);
	/** The finished recording, and its address for the player. */
	sound = $state.raw<Blob | null>(null);
	url = $state<string | null>(null);
	#recorder: MediaRecorder | null = null;
	#stream: MediaStream | null = null;
	#timer: ReturnType<typeof setInterval> | undefined;
	/** Counts the starts, so one left while the browser still asked for the microphone doesn't record. */
	#turn = 0;

	async start() {
		this.discard();
		if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
			this.problem = 'insecure';
			return;
		}
		const turn = ++this.#turn;
		this.state = 'starting';
		let stream: MediaStream;
		try {
			// Made for speech, these would swallow long notes.
			stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
		} catch {
			if (turn === this.#turn) {
				this.state = 'idle';
				this.problem = 'noMic';
			}
			return;
		}
		if (turn !== this.#turn) return void stream.getTracks().forEach((track) => track.stop());
		this.#stream = stream;
		try {
			const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
			const recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: TAKE_BITS_PER_SECOND });
			const chunks: Blob[] = [];
			recorder.ondataavailable = (event) => void (event.data.size && chunks.push(event.data));
			recorder.onstop = () => {
				if (turn !== this.#turn) return;
				this.#release();
				if (!chunks.length) return this.#fail();
				this.sound = new Blob(chunks, { type: recorder.mimeType });
				this.url = URL.createObjectURL(this.sound);
				this.state = 'done';
			};
			recorder.onerror = () => turn === this.#turn && this.#fail();
			recorder.start();
			this.#recorder = recorder;
			const began = performance.now();
			this.state = 'recording';
			this.#timer = setInterval(() => {
				this.seconds = Math.min(TAKE_MAX_SECONDS, (performance.now() - began) / 1000);
				if (this.seconds >= TAKE_MAX_SECONDS) this.stop();
			}, 100);
		} catch {
			this.#fail();
		}
	}

	stop() {
		clearInterval(this.#timer);
		if (this.#recorder?.state === 'recording') this.#recorder.stop();
	}

	/** Back to the start; the recording is gone and the microphone off. */
	discard() {
		this.#turn++;
		this.#release();
		if (this.url) URL.revokeObjectURL(this.url);
		this.url = null;
		this.sound = null;
		this.seconds = 0;
		this.problem = null;
		this.state = 'idle';
	}

	#fail() {
		this.discard();
		this.problem = 'failed';
	}

	#release() {
		clearInterval(this.#timer);
		const recorder = this.#recorder;
		this.#recorder = null;
		if (recorder?.state === 'recording') recorder.stop();
		this.#stream?.getTracks().forEach((track) => track.stop());
		this.#stream = null;
	}
}
