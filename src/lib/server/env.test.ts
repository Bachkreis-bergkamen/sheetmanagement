import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '#lib/config/index.ts';

/** What a deployment is set to (#482): the page (/einstellungen) over the variables over the preset. */

// What `cloudflare:workers` reads outside a Worker (the adapter's stand-in for dev and tests).
const vars = vi.hoisted(() => {
	const vars: Record<string, string | undefined> = {};
	Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env: vars } });
	return vars;
});

const env = await import('./env.ts');

beforeEach(() => {
	for (const key of Object.keys(vars)) delete vars[key];
	env.useStoredSettings({});
});

describe('features', () => {
	it('are all on except the ones a deployment has to choose', () => {
		expect(env.features()).toMatchObject({ loans: true, signups: true, tickets: false, mcp: false });
	});

	it('follow FEATURES_OFF and FEATURES_ON, by their German names too', () => {
		vars.FEATURES_OFF = 'leihmaterial, attendance, quatsch';
		vars.FEATURES_ON = 'karten';
		expect(env.features()).toMatchObject({ loans: false, attendance: false, tickets: true, signups: true });
		expect(env.unknownFeatures()).toEqual(['quatsch']);
	});

	it('go by the page once it saved them, not by FEATURES_OFF any more', () => {
		vars.FEATURES_OFF = 'loans';
		env.useStoredSettings({ featuresOff: ['wishes'] });
		expect(env.features()).toMatchObject({ loans: true, wishes: false });
		// Saved with nothing off is a choice as well.
		env.useStoredSettings({ featuresOff: [] });
		expect(env.isOn('wishes')).toBe(true);
	});

	it('can be turned off by the page when opt-in, but not on', () => {
		env.useStoredSettings({ featuresOff: [] });
		expect(env.isOn('tickets')).toBe(false);
		expect(env.offeredFeature('tickets')).toBe(false);
		vars.FEATURES_ON = 'tickets';
		expect(env.isOn('tickets')).toBe(true);
		expect(env.offeredFeature('tickets')).toBe(true);
		env.useStoredSettings({ featuresOff: ['tickets'] });
		expect(env.isOn('tickets')).toBe(false);
	});

	it('hide their pages while off', () => {
		vars.FEATURES_OFF = 'loans';
		expect(() => env.requireFeature('loans')).toThrow(expect.objectContaining({ status: 404 }));
		expect(() => env.requireFeature('signups')).not.toThrow();
	});
});

describe('orchestra', () => {
	it('falls back to the preset', () => {
		expect(env.orchestra()).toMatchObject({ name: config.name, shortName: config.shortName, logo: '/logo.png', badAccent: false });
	});

	it('takes the page over the variables', () => {
		Object.assign(vars, { ORCHESTRA_NAME: ' Musterorchester ', ORCHESTRA_SHORT_NAME: 'MO', ORCHESTRA_LOGO: '/demo/mo.svg' });
		expect(env.orchestra()).toMatchObject({ name: 'Musterorchester', shortName: 'MO', logo: '/demo/mo.svg' });
		env.useStoredSettings({ name: 'Stadtorchester', shortName: 'SO' });
		expect(env.orchestra()).toMatchObject({ name: 'Stadtorchester', shortName: 'SO', logo: '/demo/mo.svg' });
		// What /einstellungen shows as "without the page".
		expect(env.defaultSettings()).toMatchObject({ name: 'Musterorchester', shortName: 'MO' });
	});

	it("uses a custom name as short name rather than the preset's", () => {
		vars.ORCHESTRA_NAME = 'Musterorchester';
		expect(env.orchestra().shortName).toBe('Musterorchester');
		expect(env.defaultSettings().shortName).toBe('Musterorchester');
	});

	it('ignores a logo that is no path or https link, and reports a colour that is none', () => {
		Object.assign(vars, { ORCHESTRA_LOGO: 'javascript:alert(1)', ORCHESTRA_ACCENT: 'blau' });
		expect(env.orchestra()).toMatchObject({ logo: '/logo.png', badAccent: true });
		vars.ORCHESTRA_ACCENT = '#1d4ed8';
		expect(env.orchestra()).toMatchObject({ badAccent: false, presetLight: false });
	});
});

it.each([['true', true], ['false', false], [undefined, false]])('DEMO and RELEASE set to %s', (value, on) => {
	Object.assign(vars, { DEMO: value, RELEASE: value });
	expect([env.isDemo(), env.isRelease()]).toEqual([on, on]);
});
