import { expect, test as base, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { DEMO_PORT } from './ports.ts';

/** Each worker talks to its own demo server (playwright.config.ts), so resets don't hit another worker's test. */
export const test = base.extend({
	baseURL: async ({}, use, testInfo) => use(`http://localhost:${DEMO_PORT + testInfo.parallelIndex}`)
});
export { expect };

/**
 * Back to the demo's sample data, signed in as the admin or as a member. The tour for new
 * members is skipped, so its card doesn't sit over the page; `tour: true` keeps it.
 */
export async function resetDemo(page: Page, role: 'verwaltung' | 'mitglied' | 'eltern' = 'verwaltung', { tour = false } = {}) {
	// Form posts from elsewhere are refused (CSRF): it comes from the app itself.
	const origin = `http://localhost:${DEMO_PORT + test.info().parallelIndex}`;
	const response = await page.request.post('/demo', {
		form: { rolle: role, zuruecksetzen: '1', weiter: '/' },
		headers: { origin },
		maxRedirects: 0
	});
	expect(response.status()).toBe(303);
	if (tour) return;
	const skipped = await page.request.post('/profil?/tour', { form: { outcome: 'skipped' }, headers: { origin, 'x-sveltekit-action': 'true' } });
	expect(skipped.ok()).toBe(true);
}

/** The other demo user with the data as it is, e.g. to answer what the first one asked. */
export async function switchRole(page: Page, role: 'verwaltung' | 'mitglied') {
	const origin = `http://localhost:${DEMO_PORT + test.info().parallelIndex}`;
	const response = await page.request.post('/demo', { form: { rolle: role, weiter: '/' }, headers: { origin }, maxRedirects: 0 });
	expect(response.status()).toBe(303);
}

/** Opens a page and waits until it's interactive, so a click isn't lost before the app has started. */
export async function open(page: Page, path: string) {
	await page.goto(path);
	await page.locator('html[data-app="ready"]').waitFor({ state: 'attached' });
}

/** Opens a file's menu on the Stimmen board (/stuecke/[id]/noten), where everything one can do to it is. */
export async function fileMenu(page: Page, name: string) {
	await page.getByRole('button', { name: `Mehr zu „${name}“` }).click();
	const menu = page.getByRole('group', { name: `Mehr zu „${name}“` });
	await expect(menu).toBeVisible();
	return menu;
}

/** No serious or critical accessibility problems (#141), in light and dark. */
export async function expectAccessible(page: Page) {
	// The colours change with a transition: without it, the check sees the new colours, not halfway there.
	await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
		const serious = result.violations.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical');
		expect(
			serious.map((violation) => `${scheme}: ${violation.id} – ${violation.nodes.map((node) => node.target.join(' ')).slice(0, 3).join(', ')}`)
		).toEqual([]);
	}
}
