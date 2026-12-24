import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** "Dein Jahr" (#592): the demo member's own look back, from the profile. */
test('a member looks back at the year of their last concert', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/profil');
	await page.getByRole('link', { name: 'Rückblick ansehen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: /^Dein Jahr \d{4}$/ })).toBeVisible();

	// The demo's dates move with today: its last concert was 60 days ago, maybe in the year before.
	const year = new Date(Date.now() - 60 * 86_400_000).getFullYear();
	await open(page, `/rueckblick?jahr=${year}`);
	const concerts = page.getByRole('region', { name: 'Deine Konzerte' });
	await expect(concerts.getByRole('link', { name: /Sommerkonzert/ })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Teilen' })).toBeVisible();
	await expectAccessible(page);
});
