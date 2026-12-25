import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

test('every composer gets one full name, missing genres are filled, and steps are undone (#638)', async ({ page }) => {
	await resetDemo(page);
	await open(page, '/stuecke/angaben');
	await page.getByRole('link', { name: 'Viele auf einmal' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Komponisten & Genres' })).toBeVisible();
	await expectAccessible(page);

	const spellings = page.getByRole('region', { name: 'Schreibweisen' });
	const brahms = spellings.getByRole('listitem').filter({ has: page.getByRole('button', { name: /ändern/ }) }).filter({ hasText: 'Brahms' });
	await expect(brahms.getByLabel('Wird zu')).toHaveValue('Johannes Brahms');
	await brahms.getByRole('button', { name: '1 Stück ändern' }).click();
	await expect(page.getByRole('status').filter({ hasText: '1 Eintrag geändert.' })).toBeVisible();
	await expect(brahms).toHaveCount(0);
	await page.getByRole('button', { name: 'Rückgängig machen' }).first().click();
	await expect(page.getByRole('status').filter({ hasText: 'zurückgenommen' })).toBeVisible();
	await expect(brahms).toHaveCount(1);

	const missing = page.getByRole('region', { name: 'Fehlende Angaben' });
	await missing.getByRole('radio', { name: /Genre/ }).click();
	await missing.getByRole('button', { name: /Alle \d+ Vorschläge übernehmen/ }).click();
	await expect(page.getByRole('status').filter({ hasText: /Angaben ergänzt/ })).toBeVisible();
	await expectAccessible(page);
});

test('a new piece is offered the archive’s spelling of its composer (#638)', async ({ page }) => {
	await resetDemo(page);
	await open(page, '/stuecke');
	await page.getByRole('button', { name: /ohne Noten/ }).click();
	const composer = page.getByRole('combobox', { name: 'Komponist', exact: true });
	await composer.fill('Beethoven');
	await page.getByRole('button', { name: 'So schreiben' }).click();
	await expect(composer).toHaveValue('Ludwig van Beethoven');
	await expect(page.getByRole('button', { name: 'So schreiben' })).toHaveCount(0);
});
