import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

test('a memory from the website is public only once someone approved it', async ({ page, request }) => {
	await resetDemo(page);
	const text = 'Zur Zugabe ging das Licht aus, und wir haben einfach auswendig weitergespielt.';
	expect((await request.post('/api/geschichten', { data: { year: 1991, text, name: 'Vera' } })).ok()).toBe(true);
	const published = async () => JSON.stringify(await (await request.get('/api/geschichten')).json());
	expect(await published()).not.toContain('Zugabe');

	await open(page, '/zu-erledigen');
	await page.getByRole('link', { name: /2 Geschichten warten/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Geschichten von der Website' })).toBeVisible();
	await expectAccessible(page);
	const story = page.getByRole('region', { name: 'Zur Freigabe' }).getByRole('listitem').last();
	await expect(story.getByLabel('Geschichte')).toHaveValue(text);
	await story.getByLabel('Jahr').fill('1992');
	await story.getByRole('button', { name: 'Freigeben' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Gespeichert' })).toBeVisible();
	expect(await published()).toContain('"year":1992');
});

test('what the club collects for is on the website once it is ticked', async ({ page }) => {
	await resetDemo(page);
	// The website sends its texts itself, from Worker to Worker.
	const outline = { revision: 'e2e', pages: [{ id: 'start', title: 'Start', texts: [{ key: 'start.lead', de: 'Hallo', en: 'Hello' }] }] };
	expect((await page.request.put('/api/website-texte', { data: outline })).status()).toBe(204);
	await open(page, '/website');
	await page.getByText('Dafür sammeln wir').click();
	await page.getByLabel('Wofür? (Deutsch)').fill('Ein Kontrabass');
	await page.getByLabel('Wofür? (Englisch)').fill('A double bass');
	await page.getByLabel('Ein paar Sätze dazu (Deutsch)').fill('Für den Nachwuchs.');
	await page.getByLabel('Ein paar Sätze dazu (Englisch)').fill('For beginners.');
	await page.getByLabel('Ziel in Euro').fill('4.500');
	await page.getByLabel('Schon gesammelt, in Euro').fill('1200');
	await page.getByLabel('Auf der Website zeigen').check();
	await expectAccessible(page);
	await page.locator('form[action="?/project"]').getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Gespeichert' })).toBeVisible();
	expect((await (await page.request.get('/api/spendenprojekt')).json()).project).toMatchObject({ title: { de: 'Ein Kontrabass' }, goal: 4500, raised: 1200 });
});

test('a planner reads the mail about a published concert before it can go out', async ({ page }) => {
	await resetDemo(page);
	await open(page, '/kalender/demo-herbstkonzert?planung#website');
	const mail = page.locator('#website-mail');
	await expect(mail).toContainText('3 Menschen möchten per E-Mail von Konzerten hören.');
	await mail.getByText('Mail ansehen').click();
	await expect(mail).toContainText('Mehr zum Konzert:');
	await expectAccessible(page);
});
