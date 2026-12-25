import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

test('members change orchestra at once after a preview, and it is undone in one step (#618)', async ({ page }) => {
	await resetDemo(page);
	await open(page, '/admin');
	await page.getByRole('link', { name: 'Orchesterwechsel für viele' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Orchesterwechsel' })).toBeVisible();
	await page.getByRole('radiogroup', { name: 'Bisher in' }).getByRole('radio', { name: 'EO' }).click();
	const preview = page.getByRole('button', { name: 'Vorschau' });
	await expect(preview).toBeDisabled();
	await page.getByRole('radiogroup', { name: 'Künftig' }).getByRole('radio', { name: 'A', exact: true }).click();
	await page.getByRole('checkbox', { name: /Mia Beispiel/ }).check();
	await page.getByRole('checkbox', { name: /David Dirigent/ }).check();
	await expectAccessible(page);

	await preview.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Stimmt das so?' })).toBeVisible();
	await expect(page.getByRole('listitem').filter({ hasText: 'Mia Beispiel' })).toContainText('EO → A');
	await expect(page.getByRole('listitem').filter({ hasText: 'David Dirigent' })).toContainText('Bleibt Dirigat (EO)');
	await expectAccessible(page);
	await page.getByRole('button', { name: '2 Mitglieder umstellen' }).click();

	await expect(page.getByText(/Zuletzt umgestellt: 2 Mitglieder von EO nach A/)).toBeVisible();
	await page.getByRole('button', { name: 'Rückgängig machen' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'zurückgenommen' })).toBeVisible();
	await page.getByRole('radiogroup', { name: 'Bisher in' }).getByRole('radio', { name: 'EO' }).click();
	await expect(page.getByRole('checkbox', { name: /Mia Beispiel/ })).toBeVisible();
});
