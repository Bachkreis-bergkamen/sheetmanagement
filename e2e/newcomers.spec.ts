import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

test('a request from the website is answered, and becomes an invitation with everything filled in (#621)', async ({ page }) => {
	await resetDemo(page);
	await open(page, '/zu-erledigen');
	await page.getByRole('region', { name: /^Mitspiel-Anfragen/ }).getByRole('link', { name: /Frieda Fagott/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Mitspiel-Anfragen' })).toBeVisible();
	const frieda = page.getByRole('listitem').filter({ hasText: 'Frieda Fagott' });
	await expect(frieda.getByRole('link', { name: 'Antworten' })).toHaveAttribute('href', /^mailto:frieda\.fagott@example\.org\?subject=/);
	await frieda.getByRole('button', { name: 'Ist beantwortet' }).click();
	await expect(frieda).toContainText('beantwortet am');
	await expectAccessible(page);

	await frieda.getByRole('button', { name: 'Einladung erstellen' }).click();
	const ready = page.getByRole('status').filter({ hasText: 'Die Einladung für Frieda Fagott ist fertig' });
	await expect(ready).toBeVisible();
	await expect(frieda).toHaveCount(0);
	const mail = decodeURIComponent((await ready.getByRole('link', { name: 'Per E-Mail schicken' }).getAttribute('href'))!);
	const link = new URL(mail.match(/https?:\/\/\S+\/auth\/einladung\/\S+/)![0]);
	await expectAccessible(page);

	await open(page, link.pathname);
	await expect(page.getByLabel('Vor- und Nachname')).toHaveValue('Frieda Fagott');
	await expect(page.locator('input[name=email]')).toHaveValue('frieda.fagott@example.org');
	await expect(page.locator('input[name=instrument]').first()).toHaveValue('Fagott');
	await expect(page.getByRole('checkbox', { name: 'A', exact: true })).toBeChecked();
});
