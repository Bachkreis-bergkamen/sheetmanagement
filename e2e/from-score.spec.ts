import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** A part the archive lacks is cut out of the score: tap its staff, look through the lines, hand it in. */
test('a missing part is cut out of the score and lands among the reports', async ({ page }) => {
	test.slow();
	await resetDemo(page);
	await open(page, '/stuecke/demo-egmont/noten');
	await page.getByRole('link', { name: 'Stimme aus der Partitur' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Stimme aus der Partitur' })).toBeVisible();
	await page.getByRole('combobox', { name: 'Instrument' }).selectOption('Kontrabass');
	await page.getByRole('button', { name: 'Partitur öffnen' }).click();

	// Three pages with one system of twelve staves each; one tap is enough for all.
	const staff = (system: number) => page.getByRole('button', { name: `System ${system}, Zeile 12`, exact: true });
	await staff(1).click({ timeout: 30_000 });
	await expect(staff(3)).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByText('Alle Systeme zugeordnet')).toBeVisible();
	await page.getByRole('button', { name: 'System 2: Pausiert hier' }).click();
	await expectAccessible(page);

	await page.getByRole('button', { name: 'Stimme zusammensetzen' }).click();
	await expect(page.getByRole('heading', { name: '2. Zeilen durchsehen' })).toBeVisible({ timeout: 30_000 });
	await expect(page.getByRole('group', { name: /^Zeile \d$/ })).toHaveCount(2);
	await expect(page.getByLabel('Pausentakte')).toHaveValue('4');
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
	await expectAccessible(page);

	await page.getByRole('button', { name: 'Zum Prüfen einreichen' }).click();
	await expect(page.getByRole('status').filter({ hasText: '„Kontrabass“ liegt jetzt bei den Meldungen' })).toBeVisible({ timeout: 30_000 });
	await page.getByRole('link', { name: 'Zu den Meldungen' }).click();
	const card = page.getByRole('article').filter({ hasText: 'Neue Stimme' });
	await expect(card).toContainText('Kontrabass');
	const pdf = await page.request.get((await card.getByRole('link', { name: 'PDF ansehen' }).getAttribute('href'))!);
	expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
});
