import { describe, expect, it } from 'vitest';
import { audioParts, audioUrl, listeningOf } from './listen.ts';
import type { PartKind, PartStatus } from './types.ts';

const part = (id: string, kind: PartKind, mimeType = kind === 'audio' ? 'audio/mpeg' : 'application/pdf', status: PartStatus = 'ok') => ({ id, kind, status, mimeType, label: id });

describe('a Hörbeispiel from the folder', () => {
	it('takes the audio files, not the parts or what is only expected', () => {
		const parts = [part('Flöte', 'stimme'), part('Aufnahme', 'audio'), part('Fehlt', 'audio', 'audio/mpeg', 'missing')];
		expect(audioParts(parts).map((one) => one.id)).toEqual(['Aufnahme']);
	});

	it('plays an mp3 in the folder even with no link in the sheet', () => {
		expect(listeningOf(undefined, [part('Flöte', 'stimme'), part('a b', 'audio')])).toEqual({
			audio: [{ src: '/api/hoerbeispiel/a%20b', label: 'a b', type: 'audio/mpeg' }]
		});
	});

	it('keeps the link from the sheet beside the files', () => {
		const listening = listeningOf('https://www.youtube.com/watch?v=dQw4w9WgXcQ', [part('x', 'audio')]);
		expect(listening?.url).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
		expect(listening?.youtube).toBe('dQw4w9WgXcQ');
		expect(listening?.audio).toHaveLength(1);
	});

	it('is nothing without a link or a file', () => {
		expect(listeningOf(undefined, [part('Flöte', 'stimme')])).toBeNull();
		expect(listeningOf('https://example.org/aufnahme', [])).toEqual({
			url: 'https://example.org/aufnahme',
			youtube: null,
			audio: []
		});
	});

	it('streams through the app', () => {
		expect(audioUrl('1/2')).toBe('/api/hoerbeispiel/1%2F2');
	});
});
