import { describe, expect, it } from 'vitest';
import { fillRecordingLengths, parseRecordings, recordingName, recordingsText, recordingsTotal, tidyRecordings, withLengths } from './recordings.ts';

describe('parseRecordings', () => {
	it('reads a single link as one recording without a name', () => {
		expect(parseRecordings('https://youtu.be/ixKIQTLiWqg')).toEqual([
			{ label: undefined, url: 'https://www.youtube.com/watch?v=ixKIQTLiWqg', youtube: 'ixKIQTLiWqg' }
		]);
	});

	it('reads one recording per line with the name before the link', () => {
		const found = parseRecordings('1. Satz https://www.youtube.com/watch?v=EN8roaVnwXs\n2. Satz: https://youtu.be/ixKIQTLiWqg?t=95');
		expect(found.map((r) => [r.label, r.youtube, r.start])).toEqual([
			['1. Satz', 'EN8roaVnwXs', undefined],
			['2. Satz', 'ixKIQTLiWqg', 95]
		]);
	});

	it('splits links separated by commas, without the comma in the link', () => {
		const found = parseRecordings('https://www.youtube.com/watch?v=EN8roaVnwXs, https://youtu.be/ixKIQTLiWqg');
		expect(found.map((r) => r.youtube)).toEqual(['EN8roaVnwXs', 'ixKIQTLiWqg']);
		expect(found.every((r) => !r.label)).toBe(true);
	});

	it('keeps an apostrophe inside a link, not one quoting it', () => {
		expect(parseRecordings("https://en.wikipedia.org/wiki/Children's_Corner").map((r) => [r.url, r.note])).toEqual([["https://en.wikipedia.org/wiki/Children's_Corner", undefined]]);
		expect(parseRecordings("Original 'https://youtu.be/ixKIQTLiWqg'").map((r) => [r.label, r.youtube, r.note])).toEqual([['Original', 'ixKIQTLiWqg', undefined]]);
		expect(tidyRecordings("https://en.wikipedia.org/wiki/Children's_Corner")).toBe("https://en.wikipedia.org/wiki/Children's_Corner");
	});

	it('keeps other web links, without a video id, and drops what is no web link', () => {
		expect(parseRecordings('Spotify https://open.spotify.com/track/1?si=x\njavascript:alert(1)\nkeins')).toEqual([
			{ label: 'Spotify', url: 'https://open.spotify.com/track/1' }
		]);
	});

	it('reads nothing from an empty cell', () => {
		expect(parseRecordings(undefined)).toEqual([]);
		expect(parseRecordings('')).toEqual([]);
	});
});

describe('tidyRecordings', () => {
	it('writes each recording on a line of its own, links cleaned', () => {
		expect(tidyRecordings('Original  https://youtu.be/EN8roaVnwXs?si=abc\n\nBand: https://www.youtube.com/watch?v=ixKIQTLiWqg&list=PL1')).toBe(
			'Original https://www.youtube.com/watch?v=EN8roaVnwXs\nBand https://www.youtube.com/watch?v=ixKIQTLiWqg'
		);
	});

	it('refuses a line without a link', () => {
		expect(tidyRecordings('https://youtu.be/EN8roaVnwXs\n2. Satz')).toBeUndefined();
	});

	it('round-trips through recordingsText', () => {
		const text = '1. Satz https://www.youtube.com/watch?v=EN8roaVnwXs\nhttps://www.youtube.com/watch?v=ixKIQTLiWqg&t=30s';
		expect(recordingsText(parseRecordings(text))).toBe(text);
	});
});

describe('lengths', () => {
	it('reads a length after the link, also between links on one line', () => {
		const found = parseRecordings('1. Satz https://youtu.be/EN8roaVnwXs 7:30, Allegro https://youtu.be/ixKIQTLiWqg (1:02:05)\n3. Satz https://youtu.be/aqz-KE-bpKQ');
		expect(found.map((r) => [r.label, r.seconds])).toEqual([
			['1. Satz', 450],
			['Allegro', 3725],
			['3. Satz', undefined]
		]);
	});

	it('writes the length after the link and adds them up once all are known', () => {
		const found = parseRecordings('1. Satz https://youtu.be/EN8roaVnwXs 7:30\nhttps://youtu.be/ixKIQTLiWqg 4:05');
		expect(recordingsText(found)).toBe('1. Satz https://www.youtube.com/watch?v=EN8roaVnwXs 7:30\nhttps://www.youtube.com/watch?v=ixKIQTLiWqg 4:05');
		expect(recordingsTotal(found)).toBe(695);
		expect(recordingsTotal(parseRecordings('https://youtu.be/EN8roaVnwXs 7:30\nhttps://youtu.be/ixKIQTLiWqg'))).toBeUndefined();
	});

	it('takes no name for a length', () => {
		expect(parseRecordings('https://youtu.be/EN8roaVnwXs 75:99')[0].seconds).toBeUndefined();
	});

	it('fills lengths from the videos: own video whole, movements of one video until the next starts', () => {
		const found = parseRecordings(
			'I https://youtu.be/EN8roaVnwXs\nII https://youtu.be/EN8roaVnwXs?t=600\nIII https://youtu.be/EN8roaVnwXs?t=1000\nBand https://youtu.be/ixKIQTLiWqg\nHand https://youtu.be/aqz-KE-bpKQ 3:00'
		);
		const filled = withLengths(found, new Map([['EN8roaVnwXs', 1500], ['ixKIQTLiWqg', 245], ['aqz-KE-bpKQ', 999]]));
		expect(filled.map((r) => r.seconds)).toEqual([600, 400, 500, 245, 180]);
	});
});

describe('recordingName', () => {
	const two = parseRecordings('Original https://youtu.be/EN8roaVnwXs\nhttps://youtu.be/ixKIQTLiWqg');
	it('uses the name, or numbers the unnamed ones when there are several', () => {
		expect(recordingName(two, 0, 'Hörbeispiel')).toBe('Original');
		expect(recordingName(two, 1, 'Hörbeispiel')).toBe('Hörbeispiel 2');
		expect(recordingName(parseRecordings('https://youtu.be/ixKIQTLiWqg'), 0, 'Hörbeispiel')).toBe('Hörbeispiel');
	});
});

describe('links with brackets and words after them', () => {
	it('keeps a closing bracket the link opened, and drops one it did not', () => {
		const imslp = 'https://imslp.org/wiki/Symphony_No.5,_Op.67_(Beethoven,_Ludwig_van)';
		expect(parseRecordings(imslp)[0].url).toBe(imslp);
		expect(parseRecordings(`(siehe ${imslp})`)[0].url).toBe(imslp);
		expect(parseRecordings('(https://example.org/a).')[0].url).toBe('https://example.org/a');
	});

	it('keeps the words after a link when tidying', () => {
		expect(tidyRecordings('1. Satz https://youtu.be/EN8roaVnwXs 7:30 (Bernstein, live)')).toBe(
			'1. Satz https://www.youtube.com/watch?v=EN8roaVnwXs 7:30 (Bernstein, live)'
		);
	});
});

describe('fillRecordingLengths', () => {
	it('writes the lengths into the lines, keeping the rest of the text', () => {
		const text = 'Aufnahmen:\n1. Satz https://youtu.be/EN8roaVnwXs (Bernstein)\n2. Satz https://youtu.be/ixKIQTLiWqg 4:05';
		expect(fillRecordingLengths(text, new Map([['EN8roaVnwXs', 450]]))).toBe(
			'Aufnahmen:\n1. Satz https://www.youtube.com/watch?v=EN8roaVnwXs 7:30 (Bernstein)\n2. Satz https://youtu.be/ixKIQTLiWqg 4:05'
		);
	});
});
