import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** The browser draws where the notes print composer and arranger; the pieces then wait for the assistant. */
test('title pages are prepared for the assistant', async ({ page }) => {
	test.slow();
	await resetDemo(page);
	await open(page, '/stuecke/angaben');
	await page.getByRole('link', { name: 'Angaben aus den Noten' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Angaben aus den Noten' })).toBeVisible();
	await expectAccessible(page);

	const sent = page.waitForRequest((request) => request.method() === 'PUT' && request.url().includes('/titelseiten/bild'));
	await page.getByRole('button', { name: 'Titelseiten vorbereiten' }).click();
	const picture = new URL((await sent).url());
	await expect(page.getByText(/wartet darauf|warten darauf/)).toBeVisible({ timeout: 60_000 });
	await expect(page.getByRole('button', { name: 'Titelseiten vorbereiten' })).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

	const width = await page.evaluate(async (path) => (await createImageBitmap(await (await fetch(path)).blob())).width, `${picture.pathname}?stueck=${picture.searchParams.get('stueck')}`);
	expect(width).toBeGreaterThanOrEqual(720);
});
