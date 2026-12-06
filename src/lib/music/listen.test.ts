import { describe, expect, it } from 'vitest';
import { parseRecordings } from '#lib/repertoire/recordings.ts';
import { audioParts, audioUrl, listeningOf } from './listen.ts';
import type { PartKind, PartStatus } from './types.ts';

const part = (id: string, kind: PartKind, mimeType = kind === 'audio' ? 'audio/mpeg' : 'application/pdf', status: PartStatus = 'ok') => ({ id, kind, status, mimeType, label: id });

describe('a Hörbeispiel from the folder', () => {
	it('takes the audio files, not the parts or what is only expected', () => {
		const parts = [part('Flöte', 'stimme'), part('Aufnahme', 'audio'), part('Fehlt', 'audio', 'audio/mpeg', 'missing')];
		expect(audioParts(parts).map((one) => one.id)).toEqual(['Aufnahme']);
	});

	it('plays an mp3 in the folder even with no link in the sheet', () => {
		expect(listeningOf([], [part('Flöte', 'stimme'), part('a b', 'audio')])).toEqual({
			recordings: [],
			audio: [{ src: '/api/hoerbeispiel/a%20b', label: 'a b', type: 'audio/mpeg' }]
		});
	});

	it('keeps the links from the sheet beside the files, one per movement', () => {
		const listening = listeningOf(parseRecordings('I https://youtu.be/dQw4w9WgXcQ\nII https://youtu.be/ixKIQTLiWqg'), [part('x', 'audio')]);
		expect(listening?.recordings.map((r) => [r.label, r.youtube])).toEqual([
			['I', 'dQw4w9WgXcQ'],
			['II', 'ixKIQTLiWqg']
		]);
		expect(listening?.audio).toHaveLength(1);
	});

	it('is nothing without a link or a file', () => {
		expect(listeningOf([], [part('Flöte', 'stimme')])).toBeNull();
		expect(listeningOf(parseRecordings('https://example.org/aufnahme'), [])).toEqual({
			recordings: [{ label: undefined, url: 'https://example.org/aufnahme' }],
			audio: []
		});
	});

	it('streams through the app', () => {
		expect(audioUrl('1/2')).toBe('/api/hoerbeispiel/1%2F2');
	});
});
