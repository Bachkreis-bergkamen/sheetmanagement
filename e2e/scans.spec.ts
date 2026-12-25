import { expect, expectAccessible, fileMenu, open, resetDemo, test } from './demo.ts';

/** Straightening and cleaning scanned parts on the Stimmen board (#455). */
test.beforeEach(async ({ page }) => resetDemo(page));

test('straightening a crooked scan', async ({ page }) => {
	// Drawn and measured page by page, on whatever machine runs this.
	test.slow();
	await open(page, '/stuecke/demo-cancan/noten');
	const name = 'can-can violin2.pdf';
	const board = page.getByRole('region', { name: 'Stimmen und Besetzung' });
	// Counting doesn't wait for the board to load; the menu does.
	const menu = await fileMenu(page, name);
	const menus = board.getByRole('button', { name: /^Mehr zu/ });
	const files = await menus.count();
	await menu.getByRole('button', { name: 'Begradigen' }).click();
	const dialog = page.getByRole('dialog', { name: `„${name}“ begradigen und bereinigen` });
	await expect(dialog.getByText('3 Seiten werden verändert.')).toBeVisible({ timeout: 30_000 });
	// Scanned 2.4° clockwise, 1.5° the other way, and on its side.
	await expect(dialog.getByRole('slider', { name: /^Seite 1/ })).toHaveValue('-2.4');
	await expect(dialog.getByRole('slider', { name: /^Seite 2/ })).toHaveValue('1.5');
	await expectAccessible(page);
	await dialog.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText(`„${name}“ ist überarbeitet.`)).toBeVisible({ timeout: 30_000 });
	// The same file with the same name, not a second one beside it.
	await expect(menus).toHaveCount(files);
	await expect(board.getByText(name, { exact: true })).toHaveCount(1);
});

test('straightening and cleaning a whole piece, and bringing the originals back', async ({ page }) => {
	test.slow();
	await open(page, '/stuecke/demo-cancan/noten');
	const board = page.getByRole('region', { name: 'Stimmen und Besetzung' });
	await board.getByRole('button', { name: 'Ganzes Stück begradigen und bereinigen' }).click();
	const dialog = page.getByRole('dialog', { name: 'Ganzes Stück begradigen und bereinigen' });
	await expect(dialog.getByText('4 von 13 Dateien haben schiefe oder unsaubere Seiten.')).toBeVisible({ timeout: 45_000 });
	await expectAccessible(page);

	// One is left as it is, one is adjusted by hand first.
	await dialog.getByRole('checkbox', { name: /Trumpet/ }).uncheck();
	await dialog.getByTitle('„Can-Can-Viola.pdf“ Seite für Seite anpassen').click();
	const single = page.getByRole('dialog', { name: '„Can-Can-Viola.pdf“ begradigen und bereinigen' });
	await expect(single.getByRole('slider', { name: /^Seite 1/ })).toHaveValue('1.8', { timeout: 15_000 });
	await single.getByRole('slider', { name: /^Seite 1/ }).fill('2');
	// Specks all over it: cleaned unless that is taken off, and to be seen large before and after.
	await expect(single.getByRole('checkbox', { name: 'Seite 1 bereinigen' })).toBeChecked();
	await single.getByRole('button', { name: 'Seite 1 groß ansehen' }).click();
	const large = page.getByRole('dialog', { name: 'Seite 1' });
	// In the margin there is nothing but specks.
	const dark = () =>
		large.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
			const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width * 0.05, canvas.height);
			return data.filter((value, i) => i % 4 === 0 && value < 128).length;
		});
	await expect(large.getByRole('radio', { name: 'Nachher' })).toBeChecked();
	const after = await dark();
	await expectAccessible(page);
	await large.getByRole('radio', { name: 'Vorher' }).click();
	await expect.poll(dark).toBeGreaterThan(Math.max(100, after * 3));
	await large.getByRole('button', { name: 'Schließen' }).click();
	await single.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(single).toHaveCount(0);

	await dialog.getByRole('button', { name: '3 Dateien überarbeiten' }).click();
	await expect(board.getByText('3 Dateien sind überarbeitet.')).toBeVisible({ timeout: 30_000 });
	await expect(board.getByText('überarbeitet', { exact: true })).toHaveCount(3);
	await expect((await fileMenu(page, 'can-can violin2.pdf')).getByRole('button', { name: 'Original zurückholen' })).toBeVisible();
	await page.keyboard.press('Escape');

	page.on('dialog', (confirm) => confirm.accept());
	await board.getByRole('button', { name: 'Alle 3 Originale zurückholen' }).click();
	await expect(board.getByText('3 Originale sind wieder da.')).toBeVisible({ timeout: 30_000 });
	await expect(board.getByText('überarbeitet', { exact: true })).toHaveCount(0);
	// Really the scan again: it is found crooked as before.
	await (await fileMenu(page, 'can-can violin2.pdf')).getByRole('button', { name: 'Begradigen' }).click();
	await expect(page.getByRole('dialog').getByText('3 Seiten werden verändert.')).toBeVisible({ timeout: 30_000 });
});
