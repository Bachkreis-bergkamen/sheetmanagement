import { describe, expect, it } from 'vitest';
import { audioType, byteRange, TAKE_LABEL_MAX, TAKE_MAX_SECONDS, takeLabel, takeSeconds } from './takes.ts';

it('keeps a passage’s name on one line, and no empty or endless one', () => {
	expect(takeLabel('  Takt 40\n bis 56 ')).toBe('Takt 40 bis 56');
	expect(takeLabel('  ')).toBeNull();
	expect(takeLabel(undefined)).toBeNull();
	expect(takeLabel('x'.repeat(TAKE_LABEL_MAX + 1))).toBeNull();
});

it('takes whole seconds up to the longest recording', () => {
	expect(takeSeconds('12.4')).toBe(12);
	expect(takeSeconds(TAKE_MAX_SECONDS + 1)).toBe(TAKE_MAX_SECONDS + 1);
	for (const value of [0, -3, 'abc', TAKE_MAX_SECONDS + 60, undefined]) expect(takeSeconds(value)).toBeNull();
});

it('knows a recorder’s file by its bytes', () => {
	const bytes = (text: string) => new TextEncoder().encode(text);
	expect(audioType(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1]))).toBe('audio/webm');
	expect(audioType(bytes('\0\0\0 ftypiso5'))).toBe('audio/mp4');
	expect(audioType(bytes('OggS....'))).toBe('audio/ogg');
	expect(audioType(bytes('RIFF1234WAVEfmt '))).toBe('audio/wav');
	expect(audioType(bytes('<svg onload=alert(1)>'))).toBeNull();
	expect(audioType(new Uint8Array())).toBeNull();
});

describe('byteRange', () => {
	it('reads what players ask for', () => {
		expect(byteRange('bytes=0-1', 100)).toEqual({ from: 0, to: 1 });
		expect(byteRange('bytes=40-', 100)).toEqual({ from: 40, to: 99 });
		expect(byteRange('bytes=40-900', 100)).toEqual({ from: 40, to: 99 });
		expect(byteRange('bytes=-10', 100)).toEqual({ from: 90, to: 99 });
	});
	it('sends the whole file without one, and refuses one past the end', () => {
		expect(byteRange(null, 100)).toBeNull();
		expect(byteRange('bytes=-', 100)).toBeNull();
		expect(byteRange('bytes=0-1,5-6', 100)).toBeNull();
		expect(byteRange('bytes=100-', 100)).toBe('outside');
	});
});
