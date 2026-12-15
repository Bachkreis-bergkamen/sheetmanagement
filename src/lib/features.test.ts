import { describe, expect, it } from 'vitest';
import { featureOfPath } from '#lib/pages.ts';
import { ALL_ON, resolveFeatures } from './features.ts';

describe('resolveFeatures', () => {
	it('has everything on by default, except what a deployment must turn on itself', () => {
		expect(resolveFeatures()).toEqual({ features: { ...ALL_ON, tickets: false, mcp: false }, unknown: [] });
	});

	it('turns on what FEATURES_ON or the preset names, and FEATURES_OFF wins', () => {
		expect(resolveFeatures({}, '', 'Karten').features.tickets).toBe(true);
		expect(resolveFeatures({ tickets: true }).features.tickets).toBe(true);
		expect(resolveFeatures({}, 'karten', 'tickets').features.tickets).toBe(false);
		expect(resolveFeatures({}, '', 'tikets').unknown).toEqual(['tikets']);
		expect(resolveFeatures({}, '', 'KI').features.mcp).toBe(true);
	});

	it('turns off what FEATURES_OFF names, by key or German word, on top of the preset', () => {
		const { features, unknown } = resolveFeatures({ offline: false }, 'Leihmaterial, gema;anwesenheit  calendarFeed');
		expect(Object.entries(features).filter(([, on]) => !on).map(([key]) => key).sort()).toEqual(
			['attendance', 'calendarFeed', 'loans', 'mcp', 'musicReport', 'offline', 'tickets'].sort()
		);
		expect(unknown).toEqual([]);
	});

	it('returns words that name no feature', () => {
		expect(resolveFeatures({}, 'leihmaterial, gemma').unknown).toEqual(['gemma']);
	});
});

describe('featureOfPath', () => {
	it('knows the pages and files of each feature', () => {
		expect(featureOfPath('/leihmaterial')).toBe('loans');
		expect(featureOfPath('/wuensche')).toBe('wishes');
		expect(featureOfPath('/kalender/abc.ics')).toBe('calendarFeed');
		expect(featureOfPath('/kalender/abc/anwesenheit')).toBe('attendance');
		expect(featureOfPath('/kalender/abc/anwesenheit/__data.json')).toBe('attendance');
		expect(featureOfPath('/kalender/abc/musikfolge.csv')).toBe('musicReport');
		for (const path of ['/mcp', '/oauth/authorize', '/oauth/token', '/.well-known/oauth-protected-resource/mcp']) expect(featureOfPath(path)).toBe('mcp');
		for (const path of ['/kalender/abc/karten', '/einlass/abc', '/karte/xyz', '/api/karten/abc', '/api/einlass/abc']) {
			expect(featureOfPath(path)).toBe('tickets');
		}
		// The Übebereich's hub, not the practice viewer of a part below it.
		expect(featureOfPath('/ueben')).toBe('drills');
		expect(featureOfPath('/ueben/__data.json')).toBe('drills');
		expect(featureOfPath('/api/ueben/runde')).toBe('drills');
		expect(featureOfPath('/api/ueben/tage')).toBe('drills');
		expect(featureOfPath('/api/ueben/teilen')).toBe('drills');
		expect(featureOfPath('/ueben/stand')).toBe('drills');
		expect(featureOfPath('/api/ueben')).toBeUndefined();
		expect(featureOfPath('/ueben/1AbC')).toBeUndefined();
	});

	it("knows the date polls, the Kummerkasten, the parents' area and the Chronik (#395)", () => {
		expect(featureOfPath('/termine')).toBe('polls');
		expect(featureOfPath('/termine/abc')).toBe('polls');
		expect(featureOfPath('/kummerkasten/abc')).toBe('kummer');
		expect(featureOfPath('/eltern')).toBe('parents');
		expect(featureOfPath('/eltern/mitteilungen')).toBe('parents');
		// The parents' messages go through the Kummerkasten.
		expect(featureOfPath('/eltern/nachrichten')).toBe('kummer');
		expect(featureOfPath('/chronik/saison')).toBe('chronicle');
		expect(resolveFeatures({}, 'kummerkasten, elternbereich, chronik, umfragen').features).toMatchObject({ kummer: false, parents: false, chronicle: false, polls: false });
	});

	it('leaves every other page alone', () => {
		for (const path of ['/', '/kalender', '/kalender/abc', '/kalender/abc/drucken', '/leihmaterialien', '/stuecke/wuensche', '/kartei']) {
			expect(featureOfPath(path)).toBeUndefined();
		}
	});
});
