import { expect, expectAccessible, open, resetDemo, switchRole, test } from './demo.ts';

test('a member asks for a piece to be rehearsed, and the rehearsal plan counts it without a name (#615)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/meine-noten');
	const piece = page.locator('li.piece').filter({ hasText: 'Nachtmusik' }).filter({ has: page.getByRole('button', { name: 'Bitte proben' }) }).last();
	await piece.getByRole('button', { name: 'Bitte proben' }).click();
	const dialog = page.getByRole('dialog', { name: /Bitte proben/ });
	await dialog.getByLabel('Welche Stelle?').fill('ab Takt 40');
	await expectAccessible(page);
	await dialog.getByRole('button', { name: 'Wünschen' }).click();
	await expect(dialog).toHaveCount(0);
	const asked = page.getByRole('button', { name: 'Probenwunsch: ab Takt 40' });
	await expect(asked.first()).toBeVisible();

	// The planner: four violins with their passages, the flute only in the total, no names.
	await switchRole(page, 'verwaltung');
	await open(page, '/kalender/demo-herbstkonzert/probenplan');
	const overview = page.getByRole('region', { name: 'Wie oft geprobt' });
	await expect(overview).toContainText('5 Probenwünsche');
	await expect(overview).toContainText('Geige (4): ab Takt 28 · ab Takt 40 · Schluss, ab Takt 51');
	await expect(overview).not.toContainText(/Flöte|Takt 5$|Mia|Greta/);
	await expectAccessible(page);

	// Taken back, it's gone from the plan.
	await switchRole(page, 'mitglied');
	await open(page, '/meine-noten');
	await asked.first().click();
	await page.getByRole('dialog').getByRole('button', { name: 'Zurücknehmen' }).click();
	await expect(asked).toHaveCount(0);
});
