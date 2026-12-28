import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** Percussion scanned as one pile: its page tops are drawn, the proposal is changed or accepted, the parts are in the folder. */
test('a pile of percussion becomes one file per part', async ({ page }) => {
	test.slow();
	await resetDemo(page);
	await open(page, '/stuecke/aufteilen');
	await expect(page.getByRole('heading', { level: 1, name: 'Stimmen aufteilen' })).toBeVisible();
	await page.getByRole('button', { name: 'Seitenköpfe vorbereiten' }).click();

	const proposal = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Can-Can' }) });
	await expect(proposal).toContainText('Percussion 1', { timeout: 30_000 });
	await expect(proposal).toContainText('Seiten 1-2');
	const sheet = proposal.getByRole('img', { name: 'Die Seitenköpfe von „Can-Can - Percussion.pdf“' });
	expect(await sheet.evaluate(async (img: HTMLImageElement) => (await img.decode(), img.naturalWidth))).toBeGreaterThan(1200);
	// Files that turned out to have one page aren't asked about.
	await expect(page.getByRole('button', { name: 'Seitenköpfe vorbereiten' })).toHaveCount(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
	await expectAccessible(page);

	// "Ändern" starts from what was proposed.
	await proposal.getByRole('button', { name: 'Ändern' }).click();
	const split = page.getByRole('dialog', { name: '„Can-Can - Percussion.pdf“ zerteilen' });
	await expect(split.getByRole('combobox', { name: 'Stimme' }).nth(2)).toHaveValue('Mallet Percussion');
	await expect(split.getByRole('textbox', { name: 'Seiten' }).nth(0)).toHaveValue('1-2');
	await split.getByRole('button', { name: 'Abbrechen' }).click();

	await proposal.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(page.getByText('1 Datei ist aufgeteilt.')).toBeVisible({ timeout: 30_000 });
	await expect(proposal).toHaveCount(0);
	// The demo's other percussion file with several pages has no proposal yet.
	await expect(page.getByText('1 Datei wartet auf einen Vorschlag.')).toBeVisible();

	await open(page, '/stuecke/demo-cancan/noten');
	const board = page.getByRole('region', { name: 'Stimmen und Besetzung' });
	for (const part of ['Percussion I', 'Percussion II', 'Mallet Percussion']) await expect(board.getByText(new RegExp(`Can.Can - ${part}\\.pdf`)).first()).toBeVisible();
	await expect(board.getByText('Can-Can - Percussion.pdf')).toHaveCount(0);
});
