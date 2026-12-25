import { expect, expectAccessible, fileMenu, open, resetDemo, test } from './demo.ts';

/** Splitting, joining, moving and uploading parts on the Stimmen board. Straightening is in scans.spec.ts. */
test.beforeEach(async ({ page }) => {
	await resetDemo(page);
	await open(page, '/stuecke/demo-cancan/noten');
});

test('a PDF is cut into two parts, and two are joined into one', async ({ page }) => {
	test.slow();
	const board = page.getByRole('region', { name: 'Stimmen und Besetzung' });
	await (await fileMenu(page, 'can-can violin2.pdf')).getByRole('button', { name: 'Zerteilen' }).click();
	const split = page.getByRole('dialog', { name: '„can-can violin2.pdf“ zerteilen' });
	await expect(split.getByRole('button', { name: 'Seite 3: Stimme 2' })).toBeVisible();
	const names = split.getByRole('combobox', { name: 'Stimme' });
	const pages = split.getByRole('textbox', { name: 'Seiten' });
	await expect(pages.nth(0)).toHaveValue('1-2');
	await expectAccessible(page);

	// Without names it doesn't start; a click on a page gives it to the next part.
	await split.getByRole('button', { name: 'Zerteilen' }).click();
	await expect(split.getByRole('alert')).toContainText('für jede Stimme einen Namen');
	await names.nth(0).fill('Geige 2');
	await names.nth(1).fill('Geige 3');
	await split.getByRole('button', { name: 'Seite 2: Geige 2' }).click();
	await expect(pages.nth(0)).toHaveValue('1');
	await expect(pages.nth(1)).toHaveValue('2-3');

	// A page large, turned with the keys; Escape goes back to all pages, not out of the window.
	await split.getByRole('button', { name: 'Seite 1 groß ansehen' }).click();
	await page.keyboard.press('ArrowRight');
	await expect(split.getByRole('region', { name: 'Seite 2 von 3' })).toBeVisible();
	await expectAccessible(page);
	await page.keyboard.press('Escape');
	await expect(split.getByRole('button', { name: 'Seite 1 groß ansehen' })).toBeVisible();

	await split.getByRole('button', { name: 'Zerteilen' }).click();
	await expect(board.getByText('In 2 Stimmen zerteilt.')).toBeVisible({ timeout: 30_000 });
	await expect(split).toHaveCount(0);
	await expect(board.getByText('Can Can - Geige II.pdf')).toBeVisible();
	await expect(board.getByText('can-can violin2.pdf')).toHaveCount(0);

	// Picking files to merge starts in one file's menu; then every file shows its checkbox.
	await (await fileMenu(page, 'Can Can - Geige II.pdf')).getByRole('button', { name: 'Mit anderen zusammenfügen' }).click();
	await expect(board.getByRole('checkbox', { name: 'Can Can - Geige II.pdf zum Zusammenfügen auswählen' })).toBeChecked();
	await board.getByRole('checkbox', { name: 'Can Can - Geige III.pdf zum Zusammenfügen auswählen' }).check();
	await board.getByRole('button', { name: 'Zusammenfügen', exact: true }).click();
	const merge = page.getByRole('dialog', { name: '2 Dateien zusammenfügen' });
	await expect(merge.getByRole('combobox', { name: 'Stimme der neuen Datei' })).toHaveValue('Geige 2 & 3');
	await expectAccessible(page);
	await merge.getByRole('button', { name: 'Zusammenfügen' }).click();
	await expect(board.getByText('„Geige 2 & 3“ angelegt.')).toBeVisible({ timeout: 30_000 });
});

test('a file moved onto a taken row asks first, a new one is checked before it goes up', async ({ page }) => {
	const board = page.getByRole('region', { name: 'Stimmen und Besetzung' });
	const file = { mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') };
	await board.locator('input[type="file"][multiple]').setInputFiles([
		{ name: 'Can-Can Oboe.pdf', ...file },
		{ name: 'xyz.pdf', ...file }
	]);
	await expect(board.getByRole('combobox', { name: 'Stimme für Can-Can Oboe.pdf' })).toHaveValue('Oboe');
	await board.getByRole('combobox', { name: 'Stimme für xyz.pdf' }).fill('Fagott');
	await board.getByRole('button', { name: '2 Dateien hochladen' }).click();
	await expect(board.getByText('Can Can - Fagott.pdf')).toBeVisible();

	const menu = await fileMenu(page, 'Can Can - Fagott.pdf');
	await expectAccessible(page);
	await menu.getByRole('combobox', { name: 'Can Can - Fagott.pdf auf eine andere Stimme legen' }).selectOption('Oboe');
	const question = board.getByRole('alert');
	await expect(question).toContainText('„Oboe“ hat schon eine Datei');
	await expectAccessible(page);
	// On a phone the board once pushed the page wider than the screen. A wide font shows it on every machine.
	await page.addStyleTag({ content: "* { font-family: 'DejaVu Sans', Verdana, sans-serif !important; }" });
	expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
	await question.getByRole('button', { name: 'Ersetzen (die andere in den Papierkorb)' }).click();
	await expect(question).toHaveCount(0);
	await expect(board.getByText('Umbenannt in „Can Can - Oboe.pdf“.')).toBeVisible();
	await expect(board.getByText('Can Can - Fagott.pdf')).toHaveCount(0);
});
