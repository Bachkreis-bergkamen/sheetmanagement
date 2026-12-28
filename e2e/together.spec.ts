import { expect, expectAccessible, open, resetDemo, switchRole, test } from './demo.ts';

/** Practising and playing together: the cat, the forest, recordings from the section, buddies, and the audience's favourite. */

// A microphone that beeps, allowed without asking.
test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, permissions: ['microphone'] });

test('the cat at the practice tree answers when tapped (#664)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/ueben');
	await page.getByText('Dein Stand').click();
	const cat = page.getByRole('button', { name: /Orchesterkatze/ });
	await cat.click();
	await expect(page.getByText(/Miau!|Weck mich mit Musik/)).toBeVisible();
	await expectAccessible(page);
});

test('a member plants their tree in the forest and takes it out again (#665)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/ueben');
	await page.getByText('Dein Stand').click();
	await page.getByRole('link', { name: 'Orchesterwald' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Orchesterwald' })).toBeVisible();
	await expect(page.getByRole('img', { name: 'Ein Wald aus 6 Übebäumen' })).toBeVisible();
	await page.getByRole('button', { name: 'Meinen Baum pflanzen' }).click();
	await expect(page.getByRole('img', { name: 'Ein Wald aus 7 Übebäumen' })).toBeVisible();
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Meinen Baum wieder herausnehmen' }).click();
	await expect(page.getByRole('img', { name: 'Ein Wald aus 6 Übebäumen' })).toBeVisible();
});

test('a passage is recorded, heard, shared with the section and deleted again (#666)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/ueben/demo-egmont-9');
	await page.getByRole('button', { name: 'Einspielungen' }).click();
	const takes = page.getByRole('region', { name: 'Einspielungen' });
	const theirs = takes.getByRole('figure').filter({ hasText: 'Takt 28 bis 36, langsam' });
	await expect(theirs).toContainText('Greta Pult');
	await expect(theirs.getByRole('button', { name: /löschen/ })).toHaveCount(0);

	await takes.getByRole('button', { name: 'Stelle einspielen' }).click();
	await expect(takes.getByText('Aufnahme läuft')).toBeVisible();
	await page.waitForTimeout(1200);
	await takes.getByRole('button', { name: 'Fertig' }).click();
	await takes.getByLabel('Welche Stelle?').fill('Takt 1 bis 4');
	await expectAccessible(page);
	await takes.getByRole('button', { name: 'Teilen' }).click();
	const mine = takes.getByRole('figure').filter({ hasText: 'Takt 1 bis 4' });
	await expect(mine).toContainText('Von dir');

	// Players ask for stretches of the file, and strangers get nothing.
	const src = (await mine.locator('audio').getAttribute('src'))!;
	const part = await page.request.get(src, { headers: { range: 'bytes=0-1' } });
	expect([part.status(), part.headers()['content-range']]).toEqual([206, expect.stringMatching(/^bytes 0-1\/\d+$/)]);
	expect((await page.request.get('/api/ueben/einspielungen/unbekannt')).status()).toBe(404);

	page.once('dialog', (dialog) => dialog.accept());
	await mine.getByRole('button', { name: 'Einspielung löschen: Takt 1 bis 4' }).click();
	await expect(mine).toHaveCount(0);
});

test('a member offers to help, and the admins bring them together with someone new (#667)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/');
	await expect(page.getByRole('link', { name: /^Für dich da/ })).toContainText('Greta Pult');
	await open(page, '/patenschaften');
	await page.getByRole('button', { name: 'Ich helfe gern' }).click();
	await expect(page.getByText('Du bist dabei.')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Zusammenbringen' })).toHaveCount(0);
	await expectAccessible(page);

	await switchRole(page, 'verwaltung');
	await open(page, '/patenschaften');
	await page.getByLabel('Wer ist neu?').selectOption('jonas@example.org');
	// Another first violin comes first.
	await expect(page.getByLabel('Wer hilft?')).toHaveValue('lea@example.org');
	await page.getByLabel('Wer hilft?').selectOption('mia@example.org');
	await page.getByRole('button', { name: 'Zusammenbringen' }).click();
	await expect(page.getByText('Mia Beispiel ist jetzt für Jonas Geiger da.')).toBeVisible();
	await expectAccessible(page);

	await switchRole(page, 'mitglied');
	await open(page, '/');
	await expect(page.getByRole('link', { name: /^Du bist da für/ })).toContainText('Jonas Geiger');
});

test('after a concert members see the audience’s favourite, and a greeting once let through (#668)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	const waiting = 'Unsere Enkelin will jetzt Geige lernen';
	await open(page, '/kalender/demo-sommerkonzert');
	await expect(page.getByText(/Stimmen aus dem Publikum/)).toBeVisible();
	await expect(page.getByText('Was für ein schöner Abend!')).toBeVisible();
	await expect(page.getByText(waiting)).toHaveCount(0);

	await switchRole(page, 'verwaltung');
	await open(page, '/zu-erledigen');
	await page.getByRole('region', { name: /^Grüße aus dem Publikum/ }).getByRole('link').click();
	await expect(page.getByText(waiting)).toBeVisible();
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Allen zeigen' }).click();
	await expect(page.getByRole('button', { name: 'Allen zeigen' })).toHaveCount(0);
	await switchRole(page, 'mitglied');
	await open(page, '/kalender/demo-sommerkonzert');
	await expect(page.getByText(waiting)).toBeVisible();
});
