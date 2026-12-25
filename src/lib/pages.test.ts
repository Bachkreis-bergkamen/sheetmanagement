import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RouteId } from '$app/types';
import type { Access, Right } from '#lib/access/access.ts';
import { ABOUT } from '#lib/server/mcp/pages.ts';
import { appsMayOpen, featureOfPath, isPublicPath, PAGES, pageOf, parentMayOpen, refusalOf, routeOf, type Page } from './pages.ts';

/** Every route of the app, from the files under src/routes: its id and whether it is an endpoint. */
function routes(dir = join(process.cwd(), 'src', 'routes'), found = new Map<string, { page: boolean; endpoint: boolean }>()) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) routes(path, found);
		else if (entry.name === '+page.svelte' || entry.name === '+server.ts') {
			const id = '/' + relative(join(process.cwd(), 'src', 'routes'), dir).split(sep).join('/');
			const route = found.get(id.replace(/\/$/, '') || '/') ?? { page: false, endpoint: false };
			if (entry.name === '+page.svelte') route.page = true;
			else route.endpoint = true;
			found.set(id.replace(/\/$/, '') || '/', route);
		}
	}
	return found;
}

const all = PAGES as Record<RouteId, Page>;
const member = (rights: Right[], more: Partial<Access> = {}): Access => ({ user: { email: 'anna@example.org', name: 'Anna' }, member: true, bootstrapAdmin: false, rights: new Set(rights), ...more });
const allOn = () => true;

describe('the page registry', () => {
	it('has an entry for every route, and marks its endpoints (docs/adr/0001)', () => {
		const files = routes();
		expect([...files.keys()].sort()).toEqual(Object.keys(PAGES).sort());
		for (const [id, { page, endpoint }] of files) {
			expect(page && endpoint, `${id} is both a Seite and an endpoint`).toBe(false);
			expect(!!all[id as RouteId].endpoint, `${id}: endpoint`).toBe(endpoint);
		}
	});

	it('describes for apps only Seiten they may open', () => {
		for (const route of Object.keys(ABOUT) as RouteId[]) {
			expect(all[route].endpoint, route).toBeUndefined();
			expect(all[route].apps, route).toBeUndefined();
		}
	});

	it('opens the piece editor with the right to edit pieces only', () => {
		expect(PAGES['/stuecke/[id]/bearbeiten'].rights).toEqual(['stuecke.bearbeiten']);
	});
});

describe('routeOf', () => {
	it('takes a fixed segment before a parameter, as the router does', () => {
		expect(routeOf('/stuecke/angaben')).toBe('/stuecke/angaben');
		expect(routeOf('/stuecke/abc')).toBe('/stuecke/[id]');
		expect(routeOf('/kalender/abc.ics')).toBe('/kalender/[token].ics');
		expect(routeOf('/kalender/abc')).toBe('/kalender/[id]');
		expect(routeOf('/fotos/neu')).toBe('/fotos/neu');
		expect(routeOf('/fotos/konzert/1')).toBe('/fotos/[type]/[id]');
		expect(routeOf('/.well-known/oauth-protected-resource/mcp')).toBe('/.well-known/oauth-protected-resource/[...rest]');
		expect(routeOf('/.well-known/oauth-protected-resource')).toBe('/.well-known/oauth-protected-resource/[...rest]');
	});

	it('reads page data and a trailing slash as the Seite', () => {
		expect(routeOf('/ueben/__data.json')).toBe('/ueben');
		expect(routeOf('/__data.json')).toBe('/');
		expect(routeOf('/profil/')).toBe('/profil');
	});

	it('knows no route for an address the app does not have', () => {
		expect(routeOf('/elternabend')).toBeUndefined();
		expect(routeOf('/kalender/abc/dienste/x')).toBeUndefined();
	});
});

describe('refusalOf', () => {
	const off = (...features: string[]) => (feature: string) => !features.includes(feature);

	it('answers 404 while a feature is off, before any right', () => {
		expect(refusalOf('/leihmaterial', member([]), 'on', off('loans'))).toBe(404);
		expect(refusalOf('/eltern/nachrichten', member([]), 'on', off('kummer'))).toBe(404);
		expect(refusalOf('/eltern/nachrichten', member([]), 'on', off('parents'))).toBe(404);
	});

	it('answers 403 without a right that opens the Seite, 401 without anyone signed in', () => {
		expect(refusalOf('/meldungen', member(['ansehen']), 'on', allOn)).toBe(403);
		expect(refusalOf('/meldungen', member(['stuecke.bearbeiten']), 'on', allOn)).toBeNull();
		expect(refusalOf('/meldungen', { ...member([]), user: null }, 'on', allOn)).toBe(401);
		expect(refusalOf('/stuecke/[id]/bearbeiten', member(['archiv.bearbeiten']), 'on', allOn)).toBe(403);
	});

	it('opens the setup Seiten while sign-in is off, and nothing else that needs a right', () => {
		const open = { ...member(['ansehen']), user: null };
		expect(refusalOf('/einstellungen/status', open, 'off', allOn)).toBeNull();
		expect(refusalOf('/einstellungen/daten', open, 'off', allOn)).toBeNull();
		expect(refusalOf('/admin', open, 'off', allOn)).toBe(403);
		expect(refusalOf('/einstellungen/status', member(['ansehen']), 'on', allOn)).toBe(403);
	});

	it('leaves Seiten without rights, and record-level checks, to the route', () => {
		for (const route of ['/kalender/[id]/drucken', '/fehlende-stimmen', '/fahrten/[id]/kosten', '/ueben/stand'] as const) {
			expect(refusalOf(route, member(['ansehen']), 'on', allOn), route).toBeNull();
		}
		expect(refusalOf(null, member([]), 'on', allOn)).toBeNull();
	});
});

describe('the lists read from the registry', () => {
	it('knows the public paths', () => {
		for (const path of ['/anmelden', '/auth/passwort/abc', '/antwort/t', '/antwort/umfrage/t', '/api/fotos/1/klein', '/karte/x', '/.well-known/oauth-authorization-server/mcp']) expect(isPublicPath(path), path).toBe(true);
		for (const path of ['/oauth/authorize', '/kalender/abc', '/api/daten']) expect(isPublicPath(path), path).toBe(false);
	});

	it('knows the feature of a path', () => {
		expect(featureOfPath('/eltern/nachrichten')).toBe('kummer');
		expect(featureOfPath('/api/ueben/fortschritt')).toBe('drills');
		expect(featureOfPath('/api/ueben/notizen')).toBeUndefined();
	});

	it('keeps parents to their area', () => {
		expect(parentMayOpen('/fahrten/abc/packliste')).toBe(true);
		expect(parentMayOpen('/kalender/abc')).toBe(false);
		expect(pageOf('/eltern')?.parents).toBe('only');
	});

	it('closes sign-in to apps, and some actions of open Seiten', () => {
		expect(appsMayOpen('/auth/passwort', undefined)).toBe(false);
		expect(appsMayOpen('/profil', 'save')).toBe(true);
		expect(appsMayOpen('/profil', 'password')).toBe(false);
		expect(appsMayOpen('/profil/angaben', 'save')).toBe(true);
		for (const action of ['password', 'link', 'appRevoke', 'feed', 'feedRevoke']) expect(appsMayOpen('/profil/anmeldung', action), action).toBe(false);
		expect(appsMayOpen('/admin', 'addMember')).toBe(false);
	});
});
