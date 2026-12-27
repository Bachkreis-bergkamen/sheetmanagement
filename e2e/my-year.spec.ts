import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** "Dein Jahr" (#592): the demo member's own look back, from the profile. */
test('a member looks back at the year of their last concert', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/profil');
	await page.getByRole('link', { name: /^Dein Jahr/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: /^Dein Jahr \d{4}$/ })).toBeVisible();

	// The demo's dates move with today: its last concert was 60 days ago, maybe in the year before.
	const year = new Date(Date.now() - 60 * 86_400_000).getFullYear();
	await open(page, `/rueckblick?jahr=${year}`);
	const concerts = page.getByRole('region', { name: 'Deine Konzerte' });
	await expect(concerts.getByRole('link', { name: /Sommerkonzert/ })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Teilen' })).toBeVisible();
	await expectAccessible(page);
});

test('the year plays as a story, up to the picture to save', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	const year = new Date(Date.now() - 60 * 86_400_000).getFullYear();
	await open(page, `/rueckblick?jahr=${year}`);
	await page.getByRole('button', { name: 'Als Geschichte ansehen' }).click();
	const story = page.getByRole('dialog', { name: `Dein Jahr ${year} als Geschichte` });
	await expect(story).toContainText('Mia, das war');
	await expectAccessible(page);

	// By button, by key, and by a tap beside the buttons.
	await story.getByRole('button', { name: 'Weiter' }).click();
	await expect(story).toContainText('Mal standst du auf der Bühne');
	await expect(story).toContainText('Sommerkonzert');
	await expectAccessible(page);
	await page.keyboard.press('ArrowLeft');
	await expect(story).toContainText('Mia, das war');
	await story.getByText('Mia, das war').click();
	await expect(story).toContainText('Mal standst du auf der Bühne');

	const save = story.getByRole('button', { name: 'Bild speichern' });
	for (let i = 0; i < 8 && !(await save.count()); i++) await page.keyboard.press('ArrowRight');
	await expect(save).toBeEnabled();
	const download = page.waitForEvent('download');
	await save.click();
	expect((await download).suggestedFilename()).toBe(`Mein-Jahr-${year}.png`);
	await story.getByRole('button', { name: 'Schließen' }).click();
	await expect(story).toHaveCount(0);
});
