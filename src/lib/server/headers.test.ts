import { describe, expect, it } from 'vitest';
import { secured, securityHeaders } from './headers.ts';

describe('the security headers', () => {
	it('come with every page, beside the page’s own script policy', async () => {
		const answer = secured(new Response('Hallo', { status: 403, headers: { 'content-security-policy': "script-src 'self'" } }), '/kalender', { 'server-timing': 'a' });
		expect([answer.status, await answer.text()]).toEqual([403, 'Hallo']);
		expect(Object.fromEntries(answer.headers)).toMatchObject({
			'content-security-policy': "script-src 'self', frame-ancestors 'none'; form-action 'self'; report-uri /api/csp",
			'permissions-policy': 'camera=(self), geolocation=(), microphone=(self)',
			'strict-transport-security': 'max-age=31536000',
			'x-content-type-options': 'nosniff',
			'x-frame-options': 'DENY',
			'server-timing': 'a'
		});
	});

	it('are on redirects too, whose own headers are fixed', () => {
		const answer = secured(Response.redirect('https://example.org/', 303), '/');
		expect([answer.status, answer.headers.get('location')]).toEqual([303, 'https://example.org/']);
		expect(answer.headers.get('strict-transport-security')).toBeTruthy();
	});

	it('let the consent for an app lead back to that app', () => {
		expect(securityHeaders('/oauth/authorize')['content-security-policy']).not.toContain('form-action');
		expect(securityHeaders()['content-security-policy']).toContain("form-action 'self'");
	});
});
