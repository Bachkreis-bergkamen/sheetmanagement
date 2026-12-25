import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

test('someone helping out sees their concert and only their own parts, until the link is blocked (#620)', async ({ page, browser, baseURL }) => {
	await resetDemo(page);
	await open(page, '/kalender/demo-herbstkonzert/bestuhlung');
	await page.locator('.add-form input[name=name]').fill('Gerd Gast');
	await page.locator('.add-form select[name=instrument]').selectOption('Geige');
	await page.locator('.add-form select[name=number]').selectOption('2');
	await page.getByRole('button', { name: 'Eintragen' }).click();
	const links = page.getByRole('region', { name: 'Links für Aushilfen' });
	await links.getByRole('button', { name: 'Link erstellen (Gerd Gast)' }).click();
	const mail = decodeURIComponent((await links.getByRole('link', { name: /Per E-Mail schicken/ }).getAttribute('href'))!);
	const path = new URL(mail.match(/https?:\/\/\S+\/aushilfe\/\S+/)![0]).pathname;
	await expectAccessible(page);

	// Someone without an account, on a device of their own.
	const guest = await browser.newContext({ baseURL, locale: 'de-DE' });
	const theirs = await guest.newPage();
	await open(theirs, path);
	await expect(theirs.getByRole('heading', { level: 1, name: 'Herbstkonzert' })).toBeVisible();
	await expect(theirs.getByText('Hallo Gerd')).toContainText('Geige II');
	await expect(theirs.getByText('Ganz in Schwarz')).toBeVisible();
	const program = theirs.getByRole('region', { name: 'Programm und deine Noten' });
	const part = program.getByRole('link', { name: /Geige II.*Eine kleine Nachtmusik/ });
	await expect(program.getByRole('link', { name: /Viola|Cello|Flöte/ })).toHaveCount(0);
	const pdf = await guest.request.get((await part.getAttribute('href'))!);
	expect(pdf.headers()['content-type']).toBe('application/pdf');
	// Another part of the same piece stays closed.
	expect((await guest.request.get(`${path}/noten/demo-nachtmusik-1`)).status()).toBe(404);
	await expectAccessible(theirs);

	page.on('dialog', (dialog) => void dialog.accept());
	await links.getByRole('button', { name: 'Link sperren (Gerd Gast)' }).click();
	await expect(links.getByRole('button', { name: 'Link erstellen (Gerd Gast)' })).toBeVisible();
	await open(theirs, path);
	await expect(theirs.getByRole('alert')).toContainText('Dieser Link gilt nicht mehr');
	await guest.close();
});
