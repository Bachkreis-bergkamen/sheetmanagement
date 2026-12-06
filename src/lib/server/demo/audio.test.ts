import { describe, expect, it } from 'vitest';
import { demoWav, rangeResponse } from './audio.ts';

describe('the demo Hörbeispiel', () => {
	it('is a WAV file', () => {
		const wav = demoWav();
		expect(new TextDecoder().decode(wav.slice(0, 4))).toBe('RIFF');
		expect(new TextDecoder().decode(wav.slice(8, 12))).toBe('WAVE');
		expect(wav.length).toBeGreaterThan(10_000);
	});

	it('answers a Range like Drive', async () => {
		const body = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
		const part = rangeResponse(body, 'audio/wav', 'bytes=2-4');
		expect(part.status).toBe(206);
		expect(part.headers.get('content-range')).toBe('bytes 2-4/10');
		expect([...new Uint8Array(await part.arrayBuffer())]).toEqual([2, 3, 4]);
		expect(rangeResponse(body, 'audio/wav', 'bytes=7-').headers.get('content-range')).toBe('bytes 7-9/10');
		expect(rangeResponse(body, 'audio/wav', 'bytes=-3').headers.get('content-range')).toBe('bytes 7-9/10');
		expect(rangeResponse(body, 'audio/wav', 'bytes=20-').status).toBe(416);
		expect(rangeResponse(body, 'audio/wav', null).status).toBe(200);
	});
});
