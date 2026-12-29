import { expect, expectAccessible, open, resetDemo, switchRole, test } from './demo.ts';

/** A member uploads a part the archive lacks; someone who looks after the music confirms it. */

/** A tiny picture, as a phone's photo of a page. */
const photo = (name: string) => ({
	name,
	mimeType: 'image/png',
	buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
});

test('photos of a missing part become a PDF, and a tap puts it into the archive', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	// From "Meine Noten", where the gap is seen.
	await open(page, '/meine-noten?instrument=Kontrabass');
	await expectAccessible(page);
	await page.getByRole('link', { name: 'Hochladen oder wünschen: Kontrabass' }).first().click();
	await expect(page).toHaveURL(/\/scan-wunsch\?stueck=demo-egmont&instrument=Kontrabass/);
	await expect(page.getByRole('heading', { name: 'Hast du die Stimme selbst?' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Scan wünschen' })).toBeVisible();
	await expectAccessible(page);

	await page.getByLabel('Fotos oder PDF auswählen').setInputFiles([photo('eins.png'), photo('zwei.png')]);
	await page.getByLabel('Weitere Seite').setInputFiles(photo('drei.png'));
	const pages = page.getByRole('list', { name: 'Deine Seiten, in dieser Reihenfolge' }).getByRole('listitem');
	await expect(pages).toHaveCount(3);
	await page.getByRole('button', { name: 'Seite 2 entfernen' }).click();
	await expect(pages).toHaveCount(2);
	await expect(page.getByRole('button', { name: 'Scan wünschen' })).toBeHidden();
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Abschicken' }).click();
	await expect(page.getByRole('status').filter({ hasText: '„Kontrabass“ ist angekommen' })).toBeVisible();
	const mine = page.getByRole('region', { name: 'Von dir hochgeladen' });
	await expect(mine).toContainText('wird geprüft');
	const pdf = await page.request.get((await mine.getByRole('link', { name: 'PDF ansehen' }).getAttribute('href'))!);
	expect(pdf.headers()['content-type']).toBe('application/pdf');
	expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

	// Not in the archive before someone has looked at it.
	await open(page, '/stuecke/demo-egmont');
	await expect(page.locator('main')).not.toContainText('Ouvertüre - Kontrabass.pdf');

	await switchRole(page, 'verwaltung');
	await open(page, '/meldungen');
	const inbox = page.getByRole('region', { name: /^Neu/ });
	const card = inbox.getByRole('article').filter({ hasText: 'Neue Stimme' });
	await expect(card).toContainText('Mia Beispiel');
	await expectAccessible(page);
	await card.getByRole('button', { name: 'Ins Archiv übernehmen' }).click();
	await expect(page.getByText(/^Übernommen: .*Kontrabass\.pdf$/)).toBeVisible();
	await expect(card).toHaveCount(0);

	// There now: it can't be missing any more.
	await open(page, '/scan-wunsch?stueck=demo-egmont');
	await expect(page.getByText(/Schon im Archiv: .*Kontrabass/)).toBeVisible();
	await switchRole(page, 'mitglied');
	await open(page, '/scan-wunsch');
	await expect(page.getByRole('region', { name: 'Von dir hochgeladen' })).toContainText('im Archiv');
});

test('an upload is declined with a reason its sender sees', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/scan-wunsch?stueck=demo-egmont&instrument=Kontrabass');
	await page.getByLabel('Fotos oder PDF auswählen').setInputFiles(photo('eins.png'));
	await page.getByRole('button', { name: 'Abschicken' }).click();
	await expect(page.getByRole('region', { name: 'Von dir hochgeladen' })).toBeVisible();
	await switchRole(page, 'verwaltung');
	await open(page, '/meldungen');
	const card = page.getByRole('article').filter({ hasText: 'Neue Stimme' });
	await card.getByText('Ablehnen', { exact: true }).click();
	await card.getByLabel('Warum nicht', { exact: false }).fill('Seite 2 fehlt');
	await card.getByRole('button', { name: 'Ablehnen und löschen' }).click();
	await expect(card).toHaveCount(0);
	await switchRole(page, 'mitglied');
	await open(page, '/scan-wunsch');
	const mine = page.getByRole('region', { name: 'Von dir hochgeladen' });
	await expect(mine).toContainText('nicht übernommen');
	await expect(mine).toContainText('Seite 2 fehlt');
});

test('a voice of a flexible arrangement that is missing in one key is uploaded', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/stuecke/demo-tedeum');
	await page.getByText(/^Alle \d+ Stimmen/).click();
	await page.getByRole('radio', { name: 'Es', exact: true }).click();
	await page.getByRole('link', { name: 'Stimme 1 in Es hochladen oder wünschen' }).click();
	await expect(page).toHaveURL(/\/scan-wunsch\?stueck=demo-tedeum&instrument=Stimme&nummer=1&stimmung=Es/);
	await expect(page.getByLabel('Nummer')).toHaveValue('1');
	await expect(page.getByLabel('Stimmung')).toHaveValue('Es');
	await expectAccessible(page);
	await page.getByLabel('Fotos oder PDF auswählen').setInputFiles([photo('eins.png')]);
	await page.getByRole('button', { name: 'Abschicken' }).click();
	await expect(page.getByRole('status').filter({ hasText: '„Stimme 1 in Es“ ist angekommen' })).toBeVisible();

	await switchRole(page, 'verwaltung');
	await open(page, '/meldungen');
	await page.getByRole('article').filter({ hasText: 'Neue Stimme' }).getByRole('button', { name: 'Ins Archiv übernehmen' }).click();
	await expect(page.getByText(/^Übernommen: .*Stimme 1 in Es\.pdf$/)).toBeVisible();
	await switchRole(page, 'mitglied');
	await open(page, '/stuecke/demo-tedeum');
	await page.getByText(/^Alle \d+ Stimmen/).click();
	await page.getByRole('radio', { name: 'Es', exact: true }).click();
	await expect(page.locator('ul.voices > li').first()).toContainText('Stimme 1 in Es');
});

test('the pages of an upload can be put in another order', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/scan-wunsch?stueck=demo-egmont&instrument=Kontrabass');
	const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
	await page.getByLabel('Fotos oder PDF auswählen').setInputFiles([pdf('zwei.pdf'), pdf('drei.pdf'), pdf('eins.pdf')]);
	const pages = page.getByRole('list', { name: 'Deine Seiten, in dieser Reihenfolge' }).getByRole('listitem');
	await expect(pages).toContainText(['zwei.pdf', 'drei.pdf', 'eins.pdf']);
	await page.getByRole('button', { name: 'eins.pdf verschieben' }).click();
	await expectAccessible(page);
	await page.getByRole('button', { name: 'An Stelle 1 legen' }).click();
	await expect(pages).toContainText(['eins.pdf', 'zwei.pdf', 'drei.pdf']);
	// With a mouse, by dragging.
	await pages.nth(2).dragTo(pages.nth(0));
	await expect(pages).toContainText(['drei.pdf', 'eins.pdf', 'zwei.pdf']);
});
