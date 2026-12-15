import { describe, expect, it } from 'vitest';
import type { Access } from '#lib/access/access.ts';
import { gate } from './gate.ts';
import { isPublicPath } from '#lib/pages.ts';

const user = { email: 'anna@example.org', name: 'Anna' };
const member: Access = { user, member: true, bootstrapAdmin: false, rights: new Set(['ansehen']) };
const parent: Access = { ...member, rights: new Set(), parent: { children: [], only: true } };

describe('the sign-in gate (GHSA-j5xv-r2gr-2rpm)', () => {
	it('sends someone without a session to sign in, back to where they were', () => {
		expect(gate({ user: null, member: false, bootstrapAdmin: false, rights: new Set() }, '/stuecke', '?q=bach')).toEqual({
			pass: false,
			status: 401,
			location: '/anmelden?weiter=%2Fstuecke%3Fq%3Dbach'
		});
	});

	it('refuses a signed-in stranger, and answers 503 while the member list is unreadable', () => {
		expect(gate({ user, member: false, bootstrapAdmin: false, rights: new Set() }, '/kalender', '')).toEqual({ pass: false, status: 403, location: '/zugang' });
		expect(gate({ user, member: false, bootstrapAdmin: false, rights: new Set(), unavailable: true }, '/kalender', '')).toEqual({ pass: false, status: 503, location: null });
	});

	it("keeps a parent account in the parents' area", () => {
		expect(gate(parent, '/stuecke', '')).toEqual({ pass: false, status: 403, location: '/eltern' });
		expect(gate(parent, '/eltern', '')).toEqual({ pass: true });
		expect(gate(parent, '/fahrten/abc', '')).toEqual({ pass: true });
	});

	it('lets members through', () => {
		expect(gate(member, '/stuecke', '')).toEqual({ pass: true });
	});
});

describe('public paths', () => {
	it('leave open only what has its own key or shows nothing private', () => {
		expect(['/kalender/abc.def.ics', '/manifest.webmanifest', '/pdfjs-wasm/jbig2.wasm', '/api/warm'].every(isPublicPath)).toBe(true);
		expect(['/kalender', '/kalender/abc', '/kalender/abc/musikfolge.csv', '/stuecke', '/api/daten', '/'].some(isPublicPath)).toBe(false);
	});
});
