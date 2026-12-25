import { expect, expectAccessible, open, resetDemo, switchRole, test } from './demo.ts';

/** "2027-01-20", so many days from now: a proposal takes dates from today on. */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test('a member arranges a sectional with their own section (#622)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/meine-noten');
	await page.getByRole('link', { name: 'Stimmprobe vorschlagen' }).click();
	await expect(page.getByText('Gefragt wird eine Person außer dir.')).toBeVisible();
	await expectAccessible(page);
	await page.locator('input[name="date"]').nth(0).fill(inDays(10));
	await page.locator('input[name="date"]').nth(1).fill(inDays(11));
	await page.locator('input[name="start"]').nth(1).fill('18:00');
	await page.getByLabel('Wo? (optional)').fill('Musikraum');
	await page.getByLabel('Was wollt ihr üben? (optional)').fill('ab Takt 40');
	await page.getByRole('button', { name: 'Vorschlagen' }).click();

	await expect(page.getByRole('heading', { level: 1, name: 'Stimmprobe Geige II' })).toBeVisible();
	await expect(page.getByText('Für Geige II (EO)')).toBeVisible();
	await expect(page.getByText('Musikraum')).toBeVisible();
	await expect(page.getByText('Noch keine Antwort von: Mia Beispiel, Greta Pult')).toBeVisible();
	// Links that answer in someone else's name are the organisers' alone.
	await expect(page.getByRole('heading', { name: 'Links zum Antworten' })).toHaveCount(0);
	await expectAccessible(page);

	await page.getByRole('checkbox', { name: /Nehmen/ }).nth(1).check();
	await page.getByRole('button', { name: 'Mit 1 Termin abschließen' }).click();
	await expect(page.getByRole('link', { name: /In Google Kalender eintragen/ })).toBeVisible();
	const poll = page.url();

	// Agreed on, it stands in the calendar of the section, not in the planner's.
	await open(page, '/kalender');
	await expect(page.getByRole('link', { name: /Stimmprobe Geige II.*Verabredet/ })).toBeVisible();
	await switchRole(page, 'verwaltung');
	await open(page, '/kalender');
	await expect(page.getByRole('link', { name: /Stimmprobe Geige II/ })).toHaveCount(0);
	await open(page, poll);
	await expect(page.getByRole('heading', { level: 1, name: 'Stimmprobe Geige II' })).toBeVisible();
});
