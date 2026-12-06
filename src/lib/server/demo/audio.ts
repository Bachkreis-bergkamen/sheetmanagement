/**
 * A Hörbeispiel for the demo: a few bars of a calm tune as a small WAV (8 kHz, 8 bit, mono),
 * made on the fly, so the demo shows an audio file in a piece's folder without shipping one.
 */

const RATE = 8000;
// The notes as semitones above A4, with their length in eighths.
const TUNE: [number, number][] = [
	[-1, 1], [-5, 1], [-6, 1], [-8, 1], [-6, 1], [-5, 1],
	[-1, 1], [-5, 1], [-6, 1], [-8, 1], [-6, 1], [-5, 1],
	[-6, 1], [-5, 1], [-1, 1], [-5, 1], [-1, 1], [1, 1], [-5, 1], [1, 1], [-1, 4]
];
const EIGHTH = 0.32;

let wav: Uint8Array<ArrayBuffer> | null = null;

/** The whole file, made once. */
export function demoWav(): Uint8Array<ArrayBuffer> {
	if (wav) return wav;
	const samples: number[] = [];
	for (const [step, eighths] of TUNE) {
		const frequency = 440 * 2 ** (step / 12);
		const length = Math.round(eighths * EIGHTH * RATE);
		for (let i = 0; i < length; i++) {
			const time = i / RATE;
			// A soft attack and a long fade, like a flute that's not too sure of itself.
			const envelope = Math.min(1, time * 40) * Math.exp(-time * 2.2);
			const tone = Math.sin(2 * Math.PI * frequency * time) + 0.25 * Math.sin(4 * Math.PI * frequency * time);
			samples.push(128 + Math.round(70 * envelope * tone));
		}
	}
	const bytes = new Uint8Array(44 + samples.length);
	const view = new DataView(bytes.buffer);
	const text = (offset: number, value: string) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
	text(0, 'RIFF');
	view.setUint32(4, 36 + samples.length, true);
	text(8, 'WAVE');
	text(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true); // PCM
	view.setUint16(22, 1, true); // mono
	view.setUint32(24, RATE, true);
	view.setUint32(28, RATE, true); // bytes per second
	view.setUint16(32, 1, true); // block align
	view.setUint16(34, 8, true); // bits per sample
	text(36, 'data');
	view.setUint32(40, samples.length, true);
	bytes.set(samples, 44);
	wav = bytes;
	return bytes;
}

/** The file or the part a Range asks for, answered like Drive: 206 with Content-Range, or 416. */
export function rangeResponse(body: Uint8Array<ArrayBuffer>, type: string, range: string | null): Response {
	const size = body.length;
	const match = range?.match(/^bytes=(\d*)-(\d*)$/);
	if (!match || (!match[1] && !match[2])) {
		return new Response(body, {
			headers: {
				'content-type': type,
				'content-length': String(size),
				'accept-ranges': 'bytes'
			}
		});
	}
	// "bytes=-500": the last 500 bytes.
	const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
	const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
	if (start >= size || start > end) {
		return new Response(JSON.stringify({ error: { message: 'Requested range not satisfiable' } }), { status: 416, headers: { 'content-range': `bytes */${size}` } });
	}
	return new Response(body.slice(start, end + 1), {
		status: 206,
		headers: {
			'content-type': type,
			'content-length': String(end - start + 1),
			'content-range': `bytes ${start}-${end}/${size}`,
			'accept-ranges': 'bytes'
		}
	});
}
