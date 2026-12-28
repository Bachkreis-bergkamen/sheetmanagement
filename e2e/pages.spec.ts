import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** The main pages open, show what they're for, and pass the accessibility check (#141, #142). */
test.beforeEach(async ({ page }) => resetDemo(page));

test('start page: greeting, open work and the next dates', async ({ page }) => {
	await open(page, '/');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Hallo');
	await expect(page.getByRole('region', { name: 'Wartet auf dich' })).toContainText('Dinge warten auf dich');
	// The next date is the heading; what follows comes after it.
	await expect(page.getByRole('region', { name: 'Als Nächstes' }).getByRole('heading', { level: 2 })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Danach' })).toBeVisible();
	// Nothing wider than the screen: on a phone that widens the page, and taps land beside their buttons.
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
	await expectAccessible(page);
});

test('everything waiting in one list (#185)', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('region', { name: 'Wartet auf dich' }).getByRole('link').click();
	await expect(page).toHaveURL(/\/zu-erledigen$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Zu erledigen' })).toBeVisible();
	const reports = page.getByRole('region', { name: /^Meldungen/ });
	await expect(reports.getByRole('link')).toHaveCount(2);
	await expect(page.getByRole('region', { name: /^Zugangsanfragen/ })).toContainText('Nele Neu');
	await expectAccessible(page);

	// The organisers' area leads there too, with the same number.
	const count = await page.locator('h2 .n').allTextContents();
	await open(page, '/verwaltung');
	await page.getByRole('link', { name: `Alle ${count.reduce((sum, n) => sum + Number(n), 0)} ansehen` }).click();
	await expect(page).toHaveURL(/\/zu-erledigen$/);
});

test("the organisers' dashboard: open work, the next dates with their tools, and every area", async ({ page }) => {
	await open(page, '/verwaltung');
	await expect(page.getByRole('region', { name: 'Zu erledigen' }).getByRole('link', { name: /Jesu bleibet meine Freude/ })).toHaveAttribute('href', '/meldungen');
	const next = page.getByRole('region', { name: 'Als Nächstes' });
	await expect(next).toContainText('Zusagen');
	await expect(next.getByRole('list', { name: 'Herbstkonzert', exact: true }).getByRole('link', { name: 'Programm' })).toHaveAttribute('href', '/kalender/demo-herbstkonzert/programm');
	for (const area of ['Noten pflegen', 'Mitglieder', 'Orchester & App']) await expect(page.getByRole('region', { name: area })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
	await expectAccessible(page);

	// One click to the invitation, already open.
	await page.getByRole('link', { name: 'Mitglied einladen' }).click();
	await expect(page.getByRole('button', { name: 'Link und QR-Code erzeugen' })).toBeVisible();
	await expectAccessible(page);
});

test('status: what needs a look first, the rest folded', async ({ page }) => {
	await open(page, '/einstellungen/status');
	await expect(page.getByText('Kein E-Mail-Konto verbunden', { exact: false })).toBeVisible();
	await expect(page.getByText('Demo: alles nur im Speicher.')).toBeHidden();
	await page.getByText(/Prüfungen sind in Ordnung/).click();
	await expect(page.getByText('Demo: alles nur im Speicher.')).toBeVisible();
	await expectAccessible(page);
});

test('concert page with the programme', async ({ page }) => {
	await open(page, '/kalender/demo-herbstkonzert');
	await expect(page.getByRole('heading', { level: 1, name: 'Herbstkonzert' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Bist du dabei?' })).toBeVisible();
	await expect(page.getByText('Egmont Ouvertüre').first()).toBeVisible();
	await expectAccessible(page);
});

test('the Programmheft has a cover like the poster, in three colours', async ({ page }) => {
	await open(page, '/kalender/demo-herbstkonzert/drucken?art=programmheft');
	await expect(page.getByRole('heading', { level: 1, name: 'Herbstkonzert' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Zu den Stücken' })).toBeVisible();
	const covers = page.getByRole('navigation', { name: 'Umschlag' });
	await covers.getByRole('link', { name: 'Zum Kopieren' }).click();
	await expect(page).toHaveURL(/umschlag=copy/);
	await expect(covers.getByRole('link', { name: 'Zum Kopieren' })).toHaveAttribute('aria-current', 'true');
	await expectAccessible(page);
});

test('archive and a piece', async ({ page }) => {
	await open(page, '/stuecke');
	// How much of the Besetzung is there; the missing score is said on its own.
	const waltz = page.getByRole('link', { name: /An der schönen blauen Donau/ });
	await expect(waltz).toContainText('8 von 10 Stimmen da (80 %), 2 fehlen (20 %)');
	await expect(waltz).toContainText('Partitur fehlt');
	await expect(waltz).not.toContainText('Stimmen fehlen');
	// Without a Besetzung nobody knows of how many: the label stays.
	await expect(page.getByRole('link', { name: /Egmont Ouvertüre/ })).toContainText('Stimmen fehlen');
	await expectAccessible(page);
	await page.getByRole('link', { name: /Egmont Ouvertüre/ }).click();
	await expect(page).toHaveURL(/\/stuecke\/demo-egmont$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Egmont Ouvertüre' })).toBeVisible();
	await expectAccessible(page);

	// Everything for organisers is behind "Bearbeiten": details, sheet music and printing as tabs.
	await page.getByRole('link', { name: 'Bearbeiten', exact: true }).click();
	const tabs = page.getByRole('navigation', { name: 'Stück bearbeiten' });
	await expect(tabs.getByRole('link')).toHaveText(['Angaben', 'Noten', 'Drucken']);
	for (const [tab, title] of [['Noten', 'Noten: Egmont Ouvertüre'], ['Drucken', 'Stimmensatz: Egmont Ouvertüre'], ['Angaben', 'Bearbeiten: Egmont Ouvertüre']]) {
		await tabs.getByRole('link', { name: tab }).click();
		await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
		await expect(tabs.getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
		expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
		await expectAccessible(page);
	}
});

test('a member reports a problem with a part; the organisers’ pages stay closed', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/stuecke/demo-egmont');
	await expect(page.getByRole('link', { name: 'Noten verwalten' })).toHaveCount(0);
	// Their own part is the one large button; the others wait behind one tap.
	await expect(page.getByRole('link', { name: 'Deine Stimme: Geige II' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Oboe' }).first()).toBeHidden();
	await page.getByText('Alle 12 Stimmen zeigen').click();
	await expect(page.getByRole('link', { name: 'Oboe' }).first()).toBeVisible();
	// The background and the concerts each have a tab of their own.
	await page.getByRole('tab', { name: 'Konzerte' }).click();
	await expect(page.getByRole('link', { name: 'Oboe' }).first()).toBeHidden();
	await expect(page.getByRole('link', { name: /Herbstkonzert/ })).toBeVisible();
	await page.getByRole('tab', { name: 'Noten' }).click();
	await page.getByText('Fehlt eine Stimme oder stimmt etwas nicht?').click();
	await page.getByRole('button', { name: 'Problem melden' }).click();
	await page.getByLabel('Art des Problems').selectOption({ label: 'Schlechter Scan' });
	await page.getByLabel('Was ist betroffen?').selectOption('Oboe');
	await page.getByRole('button', { name: 'Melden', exact: true }).click();
	await expect(page.getByText('Danke! Die Meldung ist eingegangen.')).toBeVisible();
	expect((await page.request.get('/stuecke/demo-egmont/noten')).status()).toBe(403);
});

test('Meine Noten for a member', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/meine-noten');
	await expect(page.getByRole('heading', { level: 1, name: 'Meine Noten' })).toBeVisible();
	await expect(page.getByRole('heading', { name: /Herbstkonzert/ }).first()).toBeVisible();
	await expectAccessible(page);
});

test('workspace tabs count open work (#139)', async ({ page }) => {
	await open(page, '/meldungen');
	const tabs = page.getByRole('navigation', { name: 'Noten pflegen' });
	await expect(tabs.getByRole('link', { name: /Meldungen\s*2 offen/ })).toBeVisible();
	await expectAccessible(page);
});

test('the "Mehr" menu takes and returns focus', async ({ page }) => {
	await open(page, '/stuecke');
	const more = page.getByRole('button', { name: 'Mehr' }).filter({ visible: true });
	await more.click();
	const menu = page.getByRole('dialog', { name: 'Alle Seiten' });
	await expect(menu).toBeVisible();
	await expect(menu.locator(':focus')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(more).toBeFocused();
});

test('members have the Übebereich where organisers have the Verwaltung; the profile is behind the avatar', async ({ page }) => {
	const main = page.getByRole('navigation', { name: 'Hauptnavigation' }).filter({ visible: true });
	await open(page, '/');
	await expect(main.getByRole('link', { name: 'Verwaltung' })).toBeVisible();
	await expect(main.getByRole('link', { name: 'Übebereich' })).toHaveCount(0);

	await resetDemo(page, 'mitglied');
	await open(page, '/');
	await main.getByRole('link', { name: 'Übebereich' }).click();
	await expect(page).toHaveURL(/\/ueben$/);
	await expect(main.getByRole('link', { name: 'Übebereich' })).toHaveAttribute('aria-current', 'page');
	await expect(main.getByRole('link', { name: 'Profil' })).toHaveCount(0);
	await expectAccessible(page);
	await page.getByRole('banner').getByRole('link', { name: 'Profil' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profil' })).toBeVisible();
});

test('settings page', async ({ page }) => {
	await open(page, '/einstellungen');
	await expect(page.getByRole('heading', { level: 1, name: 'Einstellungen' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Funktionen' })).toBeVisible();
	await expectAccessible(page);

	// Every setting in one place (#185): the sheet and the status are sections of it.
	const sections = page.getByRole('navigation', { name: 'Bereiche der Einstellungen' });
	await expect(sections.getByRole('link')).toHaveText(['Orchester', 'Daten', 'Status']);
	await sections.getByRole('link', { name: 'Status' }).click();
	await expect(page).toHaveURL(/\/einstellungen\/status$/);
	await expect(sections.getByRole('link', { name: 'Status' })).toHaveAttribute('aria-current', 'page');

	// The old addresses keep working.
	await open(page, '/setup');
	await expect(page).toHaveURL(/\/einstellungen\/daten$/);
});

test('date polls: only for their groups (#95)', async ({ page }) => {
	await open(page, '/termine');
	await expect(page.getByRole('heading', { level: 1, name: 'Terminumfragen' })).toBeVisible();
	await page.getByRole('link', { name: /Probenwochenende/ }).click();
	await expect(page.getByText('Bester Termin')).toBeVisible();
	await expectAccessible(page);

	// A member outside Orga, Dirigat and Vorstand sees neither the entry nor the poll.
	const url = page.url();
	await resetDemo(page, 'mitglied');
	await open(page, '/termine');
	await expect(page.getByText('Gerade läuft keine Umfrage für dich.')).toBeVisible();
	const response = await page.goto(url);
	expect(response?.status()).toBe(404);
});

test('Chronik: the timeline and the numbers (#61)', async ({ page }) => {
	await open(page, '/chronik');
	await expect(page.getByRole('heading', { level: 1, name: 'Chronik' })).toBeVisible();
	await expect(page.getByText('1960er')).toBeVisible();
	await expectAccessible(page);
	await page.getByRole('radio', { name: 'In Zahlen' }).click();
	await expect(page.getByRole('heading', { name: 'Am häufigsten gespielt' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Lange nicht gespielt' })).toBeVisible();
	await expectAccessible(page);
});

test('season report for the annual meeting (#147)', async ({ page }) => {
	await open(page, '/chronik');
	await page.getByRole('link', { name: 'Saisonbericht' }).click();
	await expect(page.getByRole('heading', { level: 1, name: /Saisonbericht/ })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Zum ersten Mal gespielt' })).toBeVisible();
	await expectAccessible(page);
});

test('a rehearsal with its note, and the profile with the data download', async ({ page }) => {
	await open(page, '/kalender/demo-probe-2');
	await expect(page.getByRole('heading', { name: 'Aus der Probe' })).toBeVisible();
	await expectAccessible(page);
	await open(page, '/profil');
	await expectAccessible(page);
	await page.getByRole('link', { name: /^Meine Daten/ }).click();
	await expect(page.getByRole('link', { name: 'Meine Daten herunterladen' })).toBeVisible();
	await expectAccessible(page);
});

test('the areas of the profile, and the old links into it (#625)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/profil');
	const about = page.getByRole('link', { name: /^Über dich/ });
	await expect(about).toContainText('Geige II');
	await about.click();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await expectAccessible(page);
	for (const area of ['ansicht', 'fotos', 'anmeldung']) {
		await open(page, `/profil/${area}`);
		await expectAccessible(page);
	}
	await open(page, '/ueben/zeit');
	await expect(page.getByRole('heading', { level: 1, name: 'Übezeit' })).toBeVisible();
	await expectAccessible(page);
	// As in reminders sent before the profile was split up.
	await page.goto('/profil#leihinstrumente');
	await expect(page).toHaveURL(/\/profil\/leihinstrumente$/);
});

test('a flexible arrangement: the voices in one key, with a switch for the others', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/stuecke/demo-tedeum');
	// The demo member plays Geige II: voice 2, in C.
	await expect(page.getByRole('link', { name: 'Deine Stimme: Stimme 2 in C' })).toBeVisible();
	await page.getByText(/^Alle \d+ Stimmen/).click();
	const keys = page.getByRole('radiogroup', { name: 'Stimmung' });
	await expect(keys.getByRole('radio', { name: 'C', exact: true })).toBeChecked();
	await expect(page.locator('ul.voices > li')).toHaveCount(5);
	await expect(page.locator('ul.voices > li.own')).toContainText('Stimme 2 in C');
	await keys.getByRole('radio', { name: 'Es', exact: true }).click();
	await expect(page.locator('ul.voices > li')).toHaveCount(5);
	await expect(page.locator('ul.voices > li').first()).toContainText('nicht in Es, nur in B und C');
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
	await expectAccessible(page);
});

test('a medley shows its songs in the banner, and asks its keepers for missing ones', async ({ page }) => {
	await resetDemo(page, 'verwaltung');
	await open(page, '/stuecke?q=Operetten-Potpourri');
	await page.getByRole('link', { name: /Operetten-Potpourri/ }).first().click();
	const songs = page.getByRole('list', { name: 'Inhalt' });
	await expect(songs.getByRole('listitem')).toHaveCount(6);
	await expect(songs).toContainText('Habanera');
	await page.getByRole('button', { name: 'Alle 8 Titel zeigen' }).click();
	await expect(songs.getByRole('listitem')).toHaveCount(8);
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
	await expectAccessible(page);
	await open(page, '/stuecke?q=Filmmusik-Medley');
	await page.getByRole('link', { name: /Filmmusik-Medley/ }).first().click();
	await page.getByRole('link', { name: 'Inhalt eintragen' }).click();
	await expect(page.locator('#medley-inhalt textarea')).toBeFocused();
});
