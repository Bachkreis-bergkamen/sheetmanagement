import { expect, resetDemo, test } from './demo.ts';

/**
 * A data request that skips the root layout (`x-sveltekit-invalidated`) still passes the sign-in
 * check in the hook (GHSA-j5xv-r2gr-2rpm). The demo always has someone signed in, so this is the
 * parent account; the hook's check without a session is in src/lib/server/auth/gate.test.ts.
 */
for (const path of ['/stuecke', '/kalender', '/']) {
	test(`a parent gets no data from ${path}, also when the layout is skipped`, async ({ page }) => {
		await resetDemo(page, 'eltern');
		for (const query of ['', '?x-sveltekit-invalidated=01']) {
			const response = await page.request.get(`${path === '/' ? '' : path}/__data.json${query}`, { maxRedirects: 0 });
			expect(await response.json()).toEqual({ type: 'redirect', location: '/eltern' });
		}
	});
}

test('a member still gets the data', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	const response = await page.request.get('/stuecke/__data.json?x-sveltekit-invalidated=01');
	expect(response.ok()).toBe(true);
	expect((await response.json()).type).toBe('data');
});
