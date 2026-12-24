import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteId } from '$app/types';
import type { Right } from '#lib/access/access.ts';
import { ALL_ON } from '#lib/features.ts';
import { foundBy, searchText } from '#lib/music/text.ts';
import * as t from '#lib/i18n/texts.ts';
import { PAGES, type Page } from '#lib/pages.ts';

/** What the quick search finds besides pages, pieces and concerts: for whom, and by which words. */

const on = { ...ALL_ON };
const nextDates = vi.fn();
vi.mock('./env.ts', () => ({ features: () => on, isOn: (feature: keyof typeof on) => on[feature] }));
vi.mock('./mail/index.ts', () => ({ mailReady: async () => false }));
vi.mock('./push/index.ts', () => ({ vapidKeys: () => ({}) }));
vi.mock('./organise.ts', () => ({ nextDates: () => nextDates() }));
const { ENTRIES, searchFeatures } = await import('./search-features.ts');

const as = (rights: Right[], auth: 'on' | 'off' = 'on') => searchFeatures({ auth, access: { rights: new Set(rights) } } as unknown as App.Locals);
const find = async (query: string, rights: Right[] = ['ansehen']) =>
	(await as(rights)).filter((one) => foundBy(searchText(query).split(' '), searchText(one.title, one.sub), one.words)).map((one) => one.href);

beforeEach(() => {
	Object.assign(on, ALL_ON);
	nextDates.mockReset().mockResolvedValue([]);
});

/** Seiten the search leaves out on purpose: the start page has its own button, the others are for signing in. */
const LEFT_OUT = ['/', '/anmelden', '/zugang', '/auth/passwort', '/oauth/authorize'];

describe('the quick search', () => {
	it('finds every Seite that has an address of its own', () => {
		const listed = new Set<string>([...ENTRIES.map((entry) => entry.route), '/verwaltung', ...LEFT_OUT]);
		const missing = (Object.entries(PAGES) as [RouteId, Page][])
			.filter(([route, page]) => !page.endpoint && !page.nav && !route.includes('[') && !listed.has(route))
			.map(([route]) => route);
		expect(missing, 'add these to ENTRIES in search-features.ts').toEqual([]);
	});

	it('has other words only for pages in the menu', () => {
		for (const href of Object.keys(t.finder.pages)) expect((PAGES as Record<string, Page>)[href]?.nav, href).toBeDefined();
	});

	it('keeps every hit apart by its place and title, as the list needs', () => {
		expect(new Set(ENTRIES.map((entry) => `${entry.href} ${entry.title}`)).size).toBe(ENTRIES.length);
	});

	it('finds the random piece by the words people use', async () => {
		for (const query of ['zufall', 'Zufallsspiel', 'zufälliges Stück', 'würfel']) expect(await find(query), query).toContain('/ueben/zufall');
	});

	it('finds what sits inside a page', async () => {
		expect(await find('dark mode')).toEqual(['/profil#app']);
		expect(await find('passwort')).toContain('/profil#passwort');
		expect(await find('stimmgerät')).toEqual(['/meine-noten']);
	});

	it('shows only what someone may open and the orchestra uses', async () => {
		const member = (await as(['ansehen'])).map((one) => one.href);
		for (const href of ['/admin?einladen#einladen', '/kalender?neu#termin', '/chronik/saison', '/fotos/freigabe', '/verwaltung', '/einstellungen/daten', '/profil#email']) expect(member).not.toContain(href);
		const admin = (await as(['ansehen', 'mitglieder.verwalten', 'termine.planen'])).map((one) => one.href);
		for (const href of ['/admin?einladen#einladen', '/kalender?neu#termin', '/chronik/saison', '/verwaltung', '/einstellungen/daten']) expect(admin).toContain(href);
		on.signups = false;
		on.mcp = false;
		const without = (await as(['ansehen'])).map((one) => one.href);
		expect(without).not.toContain('/kalender/antworten');
		expect(without).not.toContain('/profil#apps');
	});

	it('offers nothing personal while sign-in is off', async () => {
		expect((await as(['ansehen'], 'off')).map((one) => one.href)).toEqual(['/install', '/einstellungen/daten', '/einstellungen/status', '/datenschutz', '/nutzungsbedingungen', '/verwaltung']);
	});

	it("adds the next dates' tools for organisers, each once, and does without when they can't be read", async () => {
		const plan = { href: '/kalender/k/probenplan', label: 'Probenplan', icon: 'calendar' };
		nextDates.mockResolvedValue([{ event: { displayTitle: 'Probe' }, tools: [plan] }, { event: { displayTitle: 'Konzert' }, tools: [plan, { href: '/kalender/k/bestuhlung', label: 'Bestuhlung', icon: 'parts' }] }]);
		expect(await find('bestuhlung', ['ansehen', 'programme.bearbeiten'])).toEqual(['/kalender/k/bestuhlung']);
		expect(await find('probenplan', ['ansehen', 'programme.bearbeiten'])).toEqual(['/kalender/k/probenplan']);
		expect(await find('probenplan')).toEqual([]);
		vi.spyOn(console, 'error').mockImplementation(() => {});
		nextDates.mockRejectedValue(new Error('down'));
		expect(await find('zufall', ['ansehen', 'programme.bearbeiten'])).toEqual(['/ueben/zufall']);
	});
});
