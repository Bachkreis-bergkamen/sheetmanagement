import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

const NAME = 'Freunde und Familie einladen';

test('a member invites friends and family with a picture and a text (#608)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/kalender/demo-herbstkonzert');
	await page.getByRole('button', { name: NAME }).click();
	const dialog = page.getByRole('dialog', { name: NAME });
	const text = dialog.getByRole('textbox', { name: 'Dein Text dazu' });
	await expect(text).toHaveValue(/Kommst du zu unserem Konzert\?\n\nHerbstkonzert\n[^]*Stadthalle Musterstadt[^]*Eintritt frei/);
	const save = dialog.getByRole('button', { name: 'Bild speichern' });
	await expect(save).toBeEnabled();
	await expectAccessible(page);

	// Drawn, not blank: the sheet, the text and the emblem behind it.
	const colours = () => dialog.locator('canvas').evaluate((canvas: HTMLCanvasElement) => new Set(new Uint32Array(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.buffer)).size);
	expect(await colours()).toBeGreaterThan(20);
	await dialog.getByRole('radio', { name: 'Status' }).click();
	await dialog.getByRole('radio', { name: 'Schwarz' }).click();
	await expect(save).toBeEnabled();
	expect(await dialog.locator('canvas').evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height])).toEqual([1080, 1920]);
	await text.fill('Kommt alle!');
	const download = page.waitForEvent('download');
	await save.click();
	expect((await download).suggestedFilename()).toBe('Herbstkonzert.png');
	// Another picture doesn't touch the member's own text.
	await expect(text).toHaveValue('Kommt alle!');
	await dialog.getByRole('button', { name: 'Schließen' }).click();
	await expect(dialog).toHaveCount(0);
});

test('a concert that is not published offers no invitation (#608)', async ({ page }) => {
	await resetDemo(page);
	await open(page, '/kalender/demo-herbstkonzert');
	await page.getByRole('radio', { name: /Planung/ }).click();
	await page.getByRole('button', { name: 'Website', exact: true }).click();
	await page.getByRole('button', { name: 'Zurückziehen' }).click();
	await expect(page.getByText('Danach können Mitglieder')).toBeVisible();
	await expect(page.getByRole('button', { name: NAME })).toHaveCount(0);
	await page.getByRole('button', { name: 'Veröffentlichen' }).click();
	await expect(page.getByRole('button', { name: NAME })).toBeVisible();
});
