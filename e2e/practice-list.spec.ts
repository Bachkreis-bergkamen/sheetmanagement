import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

test('a member puts a piece on the practice list and ticks it off in the Übebereich (#603)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/meine-noten');
	const piece = page.locator('li.piece').filter({ has: page.getByRole('button', { name: 'Auf die Übeliste' }) }).first();
	const title = (await piece.getByRole('heading').innerText()).trim();
	const same = page.locator('li.piece').filter({ has: page.getByRole('heading', { name: title }) }).first();
	await piece.getByRole('button', { name: 'Auf die Übeliste' }).click();
	await expect(same.getByRole('button', { name: 'Auf der Übeliste' })).toBeVisible();
	await expectAccessible(page);

	await page.getByRole('link', { name: /auf deiner Übeliste/ }).first().click();
	const list = page.getByRole('region', { name: 'Deine Übeliste' });
	await expect(list.getByRole('link', { name: title })).toBeVisible();
	await expectAccessible(page);
	await list.getByRole('button', { name: `${title} sitzt` }).click();
	await expect(list.getByRole('link', { name: title })).toHaveCount(0);

	// Off the list for good, also after a reload.
	await open(page, '/ueben');
	await expect(page.getByRole('link', { name: 'Egmont' })).toBeVisible();
	await expect(page.getByRole('link', { name: title })).toHaveCount(0);
});

test('the Übebereich starts with what the next rehearsal is about', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/ueben');
	const rehearsal = page.getByRole('region', { name: /^Für die Probe am/ });
	await expect(rehearsal).toContainText('Aus der letzten Probe');
	await rehearsal.getByRole('link', { name: /Themes from 007.*Geige II/ }).click();
	await expect(page).toHaveURL(/\/ueben\/[^/]+$/);
});
