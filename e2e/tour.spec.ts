import type { Page } from '@playwright/test';
import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** The tour for new members: offered once, step by step through the main pages and the profile. */
test.beforeEach(async ({ page }) => resetDemo(page, 'mitglied', { tour: true }));

const card = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });

test('taking the short start, and taking it again from the profile', async ({ page }) => {
	await open(page, '/');
	await expect(card(page, 'Willkommen, Mia!')).toBeVisible();
	await expectAccessible(page);
	await page.getByRole('button', { name: /^Kurzeinstieg/ }).click();

	// The essentials, each step on its page, with the focus on the card for keyboards and screen readers.
	const basics = [
		['/', 'Dein nächster Termin'],
		['/meine-noten', 'Meine Noten'],
		['/kalender', 'Kalender'],
		['/kalender', 'Mehr']
	] as const;
	for (const [index, [path, title]] of basics.entries()) {
		const step = card(page, title);
		await expect(step).toBeVisible();
		await expect(page).toHaveURL(new RegExp(`${path}$`));
		await expect(step.getByText(`Schritt ${index + 1} von 4`)).toBeVisible();
		await expect(step.getByRole('heading', { name: title })).toBeFocused();
		// One sentence; where to tap only for those who ask.
		await expect(step.getByRole('listitem')).toHaveCount(0);
		await expect(step.getByRole('button', { name: 'Genauer erklären' })).toBeVisible();
		await step.getByRole('button', { name: 'Weiter' }).click();
	}

	// A pause: setting up is offered, with what it holds.
	const pause = card(page, 'Das Wichtigste kennst du');
	await expect(pause.getByRole('listitem')).toContainText(['Dein Instrument', 'Ansicht und Schrift']);
	await pause.getByRole('button', { name: 'Einrichten' }).click();

	// Notifications only where they're set up; the demo has none, so that step is left out.
	const setup = [
		['/profil', 'Dein Instrument'],
		['/profil', 'Ansicht und Schrift'],
		['/profil', 'Aufs Handy']
	] as const;
	for (const [index, [path, title]] of setup.entries()) {
		const step = card(page, title);
		await expect(step).toBeVisible();
		await expect(page).toHaveURL(new RegExp(`${path}$`));
		await expect(step.getByText(`Schritt ${index + 1} von 4`)).toBeVisible();
		await step.getByRole('button', { name: 'Weiter' }).click();
	}
	const last = card(page, 'Fertig!');
	await expect(last).toBeVisible();
	await expectAccessible(page);
	await last.getByRole('button', { name: 'Fertig' }).click();
	await expect(last).toBeHidden();

	// Not offered again, also after reloading.
	await open(page, '/');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Hallo');
	await expect(card(page, /Willkommen/)).toHaveCount(0);

	await open(page, '/profil');
	await page.getByRole('button', { name: 'Tour noch einmal machen' }).click();
	await card(page, 'Tour durch die App').getByRole('button', { name: /^Kurzeinstieg/ }).click();
	const again = card(page, 'Dein nächster Termin');
	await expect(again).toBeVisible();
	await expect(page).toHaveURL(/\/$/);
	await again.getByRole('button', { name: 'Genauer erklären' }).click();
	await expect(again.getByRole('listitem')).toHaveCount(3);
	await expect(again.getByRole('button', { name: 'Genauer erklären' })).toHaveCount(0);
});

test('taking the full guide: the text size first, then where to tap on every step', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('button', { name: /^Ausführliche Führung/ }).click();
	const size = card(page, 'Kannst du alles gut lesen?');
	await expect(size.getByText('Schritt 1 von 6')).toBeVisible();
	await size.getByRole('radio', { name: 'Groß' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
	await size.getByRole('button', { name: 'Weiter' }).click();

	for (const title of ['Dein nächster Termin', 'Meine Noten', 'Kalender', 'Archiv', 'Mehr']) {
		const step = card(page, title);
		await expect(step.getByRole('listitem')).toHaveCount(3);
		// Also with large text on a phone the way on is always in view.
		await expect(step.getByRole('button', { name: 'Weiter' })).toBeInViewport({ ratio: 1 });
		if (title === 'Dein nächster Termin') await expectAccessible(page);
		await step.getByRole('button', { name: 'Weiter' }).click();
	}
	await card(page, 'Das Wichtigste kennst du').getByRole('button', { name: 'Später' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('skipping the tour, at the start or at any step', async ({ page }) => {
	// Offered on the start page only, so it never covers another page.
	await open(page, '/kalender');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Kalender');
	await expect(card(page, /Willkommen/)).toHaveCount(0);
	await open(page, '/');
	// Saved before the page is opened again: the demo server may still be starting the profile's code.
	const saved = page.waitForResponse((response) => response.url().includes('/profil?/tour'));
	await card(page, 'Willkommen, Mia!').getByRole('button', { name: 'Überspringen' }).click();
	expect((await saved).ok()).toBe(true);
	await expect(card(page, /Willkommen/)).toBeHidden();
	await open(page, '/');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Hallo');
	await expect(card(page, /Willkommen/)).toHaveCount(0);

	// Started again and ended with Escape: the page keeps going, the focus back on it.
	await open(page, '/profil');
	await page.getByRole('button', { name: 'Tour noch einmal machen' }).click();
	await page.getByRole('button', { name: /^Kurzeinstieg/ }).click();
	await expect(card(page, 'Dein nächster Termin')).toBeVisible();
	await page.getByRole('button', { name: 'Weiter' }).click();
	// The demo server may still be starting this page's code.
	await expect(card(page, 'Meine Noten')).toBeVisible({ timeout: 20_000 });
	await page.keyboard.press('Escape');
	await expect(card(page, 'Meine Noten')).toBeHidden();
	await expect(page.locator('main')).toBeFocused();
});
