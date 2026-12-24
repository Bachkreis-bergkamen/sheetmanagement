import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** Straightening scanned parts on the Stimmen board (#455). */
test.beforeEach(async ({ page }) => resetDemo(page));

test('straightening a crooked scan', async ({ page }) => {
	// Drawn and measured page by page, on whatever machine runs this.
	test.slow();
	await open(page, '/stuecke/demo-cancan');
	const name = 'can-can violin2.pdf';
	// The board is behind "Noten in Drive", which is folded.
	await page.evaluate(() => document.querySelectorAll('details').forEach((each) => (each.open = true)));
	const board = page.getByRole('region', { name: 'Stimmen und Besetzung' });
	const straighten = board.getByTitle(`„${name}“ begradigen`);
	// Drive's files load after the page.
	await expect(straighten).toBeVisible();
	const files = await board.getByRole('button', { name: 'Begradigen' }).count();
	await straighten.click();
	const dialog = page.getByRole('dialog', { name: `„${name}“ begradigen` });
	await expect(dialog.getByText('3 Seiten werden verändert.')).toBeVisible({ timeout: 30_000 });
	// Scanned 2.4° clockwise, 1.5° the other way, and on its side.
	await expect(dialog.getByRole('slider', { name: /^Seite 1/ })).toHaveValue('-2.4');
	await expect(dialog.getByRole('slider', { name: /^Seite 2/ })).toHaveValue('1.5');
	await expectAccessible(page);
	await dialog.getByRole('button', { name: 'Begradigt speichern' }).click();
	await expect(page.getByText(`„${name}“ ist begradigt.`)).toBeVisible({ timeout: 30_000 });
	// The same file with the same name, not a second one beside it.
	await expect(board.getByRole('button', { name: 'Begradigen' })).toHaveCount(files);
	await expect(straighten).toHaveCount(1);
});
