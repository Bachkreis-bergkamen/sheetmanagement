import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** The Übebereich (#300): its overview, a round of a drill, and what's kept afterwards. */
test.beforeEach(async ({ page }) => resetDemo(page, 'mitglied'));

test('a round of note reading: full screen, an answer, and the overview knows it afterwards', async ({ page }) => {
	await open(page, '/ueben');
	await page.getByRole('button', { name: 'Von vorne anfangen' }).click();
	await expect(page.getByRole('button', { name: 'Test machen' })).toBeHidden();
	await expectAccessible(page);

	// What's still locked is one line, with what's missing; a tap opens it (#626).
	await page.getByText(/^Später: noch \d+ Übungen$/).click();
	const locked = page.locator('li > details').filter({ hasText: 'Intervalle' }).first();
	await expect(locked).toContainText(/noch \d+ Tonarten/);
	await locked.locator('summary').click();
	await expect(locked.getByText(/Tonarten sicher \(jetzt \d+\)/)).toBeVisible();
	await expectAccessible(page);

	const card = page.locator('.kind').filter({ has: page.getByRole('heading', { name: 'Noten lesen' }) });
	await card.getByRole('button', { name: 'Los' }).click();
	const round = page.getByRole('region', { name: 'Noten lesen' });
	await expect(round.getByText('1 / 8')).toBeVisible();

	// Full screen and back, without losing the round.
	await page.getByRole('button', { name: 'Vollbild' }).click();
	await page.locator('.round-bar').getByRole('button', { pressed: true }).click();
	await expect(page.getByRole('button', { name: 'Vollbild' })).toHaveAttribute('aria-pressed', 'false');

	await round.getByRole('button', { name: 'Weiß ich nicht' }).click();
	await round.getByRole('button', { name: 'Runde beenden' }).click();

	// The answer counts, here and after coming back.
	await expect(card.getByText(/sicher/).first()).toBeVisible();
	await open(page, '/ueben');
	await expect(card.getByText(/sicher/).first()).toBeVisible();
	await expect(page.getByRole('button', { name: 'Test machen' })).toBeHidden();
});

test('the placement test starts and can be left', async ({ page }) => {
	await open(page, '/ueben');
	await page.getByRole('button', { name: 'Test machen' }).click();
	const round = page.getByRole('region', { name: 'Einstufung' });
	await expect(round).toBeVisible();
	await round.getByRole('button', { name: 'Runde beenden' }).click();
	await expect(page.getByRole('button', { name: 'Test machen' })).toBeVisible();
});

test('changing the instrument opens the settings, which hold what is set once', async ({ page }) => {
	await open(page, '/ueben');
	const instrument = page.locator('#einstellungen').getByRole('combobox').first();
	await expect(instrument).toBeHidden();
	await page.getByRole('button', { name: 'Instrument ändern' }).click();
	await expect(instrument).toBeFocused();
	await instrument.selectOption({ label: 'Trompete in B' });
	await expect(page.getByText('So funktioniert es')).toBeVisible();
	await page.getByText('Verlauf und Abzeichen').click();
	await expect(page.getByRole('heading', { name: /^Abzeichen/ })).toBeVisible();
	await expectAccessible(page);
});
