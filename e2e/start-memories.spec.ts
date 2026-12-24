import { expect, expectAccessible, open, resetDemo, switchRole, test } from './demo.ts';

/** The demo member said yes to last week's Serenade: one tap to its album's upload (#617), and dismissed it stays away. */
test('someone who played last week is asked for photos until they dismiss it', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/');
	const card = page.getByRole('region', { name: 'Wie war’s?' });
	await expect(card).toContainText('Serenade im Park');
	await expectAccessible(page);
	await card.getByRole('link', { name: 'Fotos hinzufügen' }).click();
	await expect(page).toHaveURL(/\/fotos\/termin\/demo-serenade#hochladen$/);
	await expect(page.getByRole('heading', { name: 'Fotos hochladen' })).toBeVisible();

	await open(page, '/');
	await card.getByRole('button', { name: 'Nicht mehr fragen' }).click();
	await expect(card).toHaveCount(0);
	await open(page, '/');
	await expect(page.getByRole('heading', { name: 'Alle Bereiche' })).toBeVisible();
	await expect(card).toHaveCount(0);
});

test('someone who didn’t play is not asked', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await switchRole(page, 'verwaltung');
	await open(page, '/');
	await expect(page.getByRole('heading', { name: 'Alle Bereiche' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Wie war’s?' })).toHaveCount(0);
});

/** The demo's history has a concert on today's date 20 years ago (#619). */
test('the start page remembers a concert on this day', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/');
	await page.getByRole('link', { name: 'Heute vor 20 Jahren: Konzert zum Stadtjubiläum' }).click();
	await expect(page.getByRole('heading', { name: /Konzert zum Stadtjubiläum/ }).first()).toBeVisible();
});
