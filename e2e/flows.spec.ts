import { expect, expectAccessible, open, resetDemo, switchRole, test } from './demo.ts';
import { problemsOf } from '../src/lib/testing/openapi.ts';

/** What members and the orga team do every week; a change that breaks one fails its pull request (#142). */
test.beforeEach(async ({ page }) => resetDemo(page));

test('signing up for a concert', async ({ page }) => {
	await open(page, '/kalender/demo-herbstkonzert');
	const yes = page.getByRole('button', { name: 'Ich komme' });
	// The button shows the answer at once; reloading before it's saved would lose it.
	const saved = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes('/kalender/demo-herbstkonzert'));
	await yes.click();
	expect((await saved).ok()).toBe(true);
	await expect(yes).toHaveAttribute('aria-pressed', 'true');
	await page.reload();
	await expect(page.getByRole('button', { name: 'Ich komme' })).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByText(/1 Zusage/)).toBeVisible();
});

test('renaming a concert to a name without "Konzert"', async ({ page }) => {
	await open(page, '/kalender/demo-herbstkonzert');
	await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
	await page.getByLabel('Titel').fill('Fördervereinsfest');
	await page.getByRole('button', { name: 'Änderungen speichern' }).click();
	await expect(page.getByText('Der Termin ist im Kalender geändert.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fördervereinsfest');
	// Still a concert, with its programme.
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fördervereinsfest');
	await expect(page.getByRole('heading', { name: 'Programm', exact: true })).toBeVisible();

	// Back to the sample data, the calendar included.
	await resetDemo(page);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Herbstkonzert');
});

test('deleting a concert of the archive', async ({ page }) => {
	await open(page, '/kalender/s-sommerkonzert-1975');
	await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
	const remove = page.getByRole('button', { name: 'Endgültig löschen' });
	// Not one tap away: first what goes and what stays.
	await expect(remove).toBeHidden();
	await page.getByText('Konzert löschen', { exact: true }).click();
	await expect(page.getByText('das Programm mit 2 Stücken')).toBeVisible();
	await expect(page.getByText('alle Stücke und ihre Noten')).toBeVisible();
	await expectAccessible(page);
	await remove.click();
	await expect(page.getByText('Das Konzert ist gelöscht.')).toBeVisible();
	expect((await page.request.get('/kalender/s-sommerkonzert-1975')).status()).toBe(404);
	await resetDemo(page);
});

test('a concert and a rehearsal without those words in their names', async ({ page }) => {
	const add = async (type: string, name: string) => {
		await open(page, '/kalender?neu=probe#termin');
		await page.getByRole('radio', { name: type, exact: true }).click();
		await page.getByLabel('Titel').fill(name);
		const date = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
		await page.getByRole('textbox', { name: 'Datum' }).fill(date.split('-').reverse().join('.'));
		await page.getByRole('button', { name: 'In den Kalender eintragen' }).click();
		await page.getByRole('link', { name: 'Ansehen' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(`^${name}`));
	};
	await add('Probe', 'Durchlauf');
	await expect(page.locator('header.head.probe')).toBeVisible();
	await add('Konzert', 'Sommerfest');
	await expect(page.locator('header.head.konzert')).toBeVisible();

	// Like a date from the Google Calendar whose name says nothing: its type is chosen on its page.
	const choose = async (type: string) => {
		await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
		await page.getByRole('radio', { name: type, exact: true }).click();
		await page.getByRole('button', { name: 'Änderungen speichern' }).click();
		await expect(page.getByText('Der Termin ist im Kalender geändert.')).toBeVisible();
	};
	await choose('Termin');
	await expect(page.locator('header.head.sonstiges')).toContainText('Sommerfest');
	await open(page, new URL(page.url()).pathname);
	await choose('Konzert');
	await expect(page.locator('header.head.konzert')).toContainText('Sommerfest');
	await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
	await expectAccessible(page);
});

test('answering from the start page', async ({ page }) => {
	// Right on the next date's card, without opening it; the page stays where it is.
	await open(page, '/');
	const card = page.getByRole('form', { name: /^Bist du dabei\?/ }).first();
	await card.getByRole('button', { name: 'Ich komme' }).click();
	// Once answered, the card says so in one line; "ändern" brings the buttons back (#214).
	const change = page.getByRole('button', { name: /^ändern: Bist du dabei\?/ }).first();
	await expect(change).toBeVisible();
	await expect(page.getByText('Du kommst').first()).toBeVisible();
	await expect(page).toHaveURL(/\/$/);
	await change.click();
	await expect(page.getByRole('form', { name: /^Bist du dabei\?/ }).first().getByRole('button', { name: 'Ich komme' })).toHaveAttribute('aria-pressed', 'true');
	// The calendar list says which dates are answered and which still wait.
	// The list, not the filter panel's options of the same name.
	await open(page, '/kalender');
	await expect(page.getByText('Du kommst').filter({ visible: true }).first()).toBeVisible();
	await expect(page.getByText('Antwort fehlt').filter({ visible: true }).first()).toBeVisible();
});

test('the programme editor saves', async ({ page }) => {
	// One list for the whole concert (#502): EO's pieces, the finale they play together, A's.
	await open(page, '/kalender/demo-herbstkonzert/programm?orchester=EO');
	const pieces = page.locator('.entries > li');
	const before = await pieces.count();
	expect(before).toBeGreaterThan(1);
	// What's set per piece, and removing it, waits behind the three dots.
	await expect(page.getByRole('button', { name: 'Entfernen' })).toHaveCount(0);
	await pieces.last().getByRole('button', { name: /anpassen$/ }).click();
	await page.getByRole('textbox', { name: /^Notiz: / }).fill('Zugabe');
	await pieces.first().getByRole('button', { name: /anpassen$/ }).click();
	await expect(pieces.last()).toContainText('Zugabe');
	await pieces.first().getByRole('button', { name: 'Entfernen' }).click();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Programm gespeichert.')).toBeVisible();
	await open(page, '/kalender/demo-herbstkonzert/programm?orchester=EO');
	await expect(pieces).toHaveCount(before - 1);
	await expect(pieces.last()).toContainText('Zugabe');
});

test('a new piece straight from the programme, with a guard against duplicates (#192)', async ({ page }) => {
	await open(page, '/kalender/demo-herbstkonzert/programm?orchester=EO');
	const search = page.getByRole('searchbox', { name: 'Stück suchen und hinzufügen …' });
	await search.fill('Ungarischer Tanz 5');
	await page.getByRole('button', { name: '„Ungarischer Tanz 5“ als neues Stück anlegen' }).click();
	// The piece is in the archive already, written another way.
	await expect(page.getByRole('heading', { name: 'Gibt es das Stück schon?' })).toBeVisible();
	await page.getByLabel('Titel').fill('Rosamunde');
	await page.getByLabel('Komponist').fill('Schubert');
	await page.getByRole('button', { name: 'Anlegen und hinzufügen' }).click();
	await expect(page.locator('.entries').getByText('Rosamunde')).toBeVisible();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Programm gespeichert.')).toBeVisible();
	await open(page, '/kalender/demo-herbstkonzert/programm?orchester=EO');
	await expect(page.locator('.entries').getByText('Rosamunde')).toBeVisible();
});

test('the completeness check finds a short part, which can be marked or dismissed (#93)', async ({ page }) => {
	await open(page, '/einstellungen/status');
	await page.getByText('Aufgaben von Hand starten').click();
	await page.getByRole('button', { name: 'Stimmen prüfen jetzt ausführen' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Stimmen geprüft' })).toBeVisible();

	await open(page, '/fehlende-stimmen');
	const sleigh = page.locator('.piece').filter({ hasText: 'Sleigh Ride' });
	await expect(sleigh.getByText('vielleicht unvollständig: 1 Seite, die anderen meist 3')).toBeVisible();
	await sleigh.getByRole('button', { name: 'Stimmt so' }).click();
	await expect(page.locator('.piece').filter({ hasText: 'Sleigh Ride' })).toHaveCount(0);

	// Back to the sample data: the hint is there again, and confirming it renames the file.
	await resetDemo(page);
	await open(page, '/einstellungen/status');
	await page.getByText('Aufgaben von Hand starten').click();
	await page.getByRole('button', { name: 'Stimmen prüfen jetzt ausführen' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Stimmen geprüft' })).toBeVisible();
	await open(page, '/fehlende-stimmen');
	await page.locator('.piece').filter({ hasText: 'Sleigh Ride' }).getByRole('button', { name: 'Als UNVOLLSTÄNDIG markieren' }).click();
	await expect(page.locator('.piece').filter({ hasText: 'Sleigh Ride' }).getByText('Seiten fehlen')).toBeVisible();
	await expect(page.getByText(/vielleicht unvollständig/)).toHaveCount(0);
});

test('deleting a member with all their data, after a preview (#158)', async ({ page }) => {
	await open(page, '/admin');
	await page.getByPlaceholder('Mitglieder suchen …').fill('Mia Beispiel');
	const row = page.locator('li').filter({ hasText: 'Mia Beispiel' }).first();
	await row.getByRole('button', { name: 'Bearbeiten' }).click();
	await page.getByRole('button', { name: 'Alle Daten löschen …' }).click();
	const preview = page.locator('form.erase');
	await expect(preview.getByRole('heading', { name: 'Alle Daten von Mia Beispiel löschen' })).toBeVisible();
	// Her row goes; her +1 on a wish stays, without her name.
	await expect(preview.getByText('Mitglieder')).toBeVisible();
	await expect(preview.getByText('Wünsche')).toBeVisible();
	page.once('dialog', (dialog) => dialog.accept());
	await preview.getByRole('button', { name: 'Endgültig löschen' }).click();
	await expect(page.getByText('Die Daten von Mia Beispiel sind gelöscht.')).toBeVisible();
	await page.getByPlaceholder('Mitglieder suchen …').fill('Mia Beispiel');
	await expect(page.locator('li').filter({ hasText: 'Mia Beispiel' })).toHaveCount(0);
});

test('a retention period set on the settings page, applied by its job (#158)', async ({ page }) => {
	await open(page, '/einstellungen');
	await page.getByLabel('Namen bei Zu- und Absagen und Anwesenheit behalten für (Saisons)').fill('2');
	await page.getByRole('button', { name: 'Speichern', exact: true }).first().click();
	await expect(page.getByRole('status').filter({ hasText: 'Gespeichert' }).first()).toBeVisible();
	await open(page, '/einstellungen');
	await expect(page.getByLabel('Namen bei Zu- und Absagen und Anwesenheit behalten für (Saisons)')).toHaveValue('2');

	await open(page, '/einstellungen/status');
	await page.getByText('Aufgaben von Hand starten').click();
	await page.getByRole('button', { name: 'Aufbewahrung jetzt ausführen' }).click();
	// The demo's rehearsals are from the last weeks: nothing is old enough yet.
	await expect(page.getByRole('status').filter({ hasText: /0 Einträge von vor dem \d{4}-09-01 ohne Namen/ })).toBeVisible();
});

test('taking attendance', async ({ page }) => {
	await open(page, '/kalender/demo-probe-2/anwesenheit');
	const boxes = page.getByRole('checkbox');
	await boxes.first().check({ force: true });
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Anwesenheit gespeichert.')).toBeVisible();
	await expect(page.getByText(/\d+ von \d+ da/)).toBeVisible();
});

test('a YouTube link is saved clean (#133)', async ({ page }) => {
	await open(page, '/stuecke/demo-egmont/bearbeiten');
	// The recording is among the fields under "Weitere Angaben" (#185).
	await page.getByText('Weitere Angaben').click();
	const field = page.getByLabel('Hörbeispiel');
	await field.fill('https://youtu.be/dQw4w9WgXcQ?si=Teilen123');
	await field.blur();
	await expect(field).toHaveValue('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
	// The video's length is asked once the link is in, and offered right there, not filled in.
	await expect(page.getByText(/^Das Video dauert \d+:\d\d\./)).toBeVisible();
	await page.getByRole('button', { name: 'Als Dauer übernehmen' }).click();
	await expect(page.getByLabel('Dauer')).toHaveValue(/^\d+:\d\d$/);
	// Marked as a suggestion until someone looks at it.
	await expect(page.getByText('Vorschlag (Video) – stimmt das?')).toBeVisible();
	await expect(page.getByText('1 übernommener Vorschlag ist noch nicht geprüft.')).toBeVisible();
	await page.getByRole('button', { name: 'Passt' }).click();
	await expect(page.getByText('Vorschlag (Video) – stimmt das?')).toHaveCount(0);
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page).toHaveURL(/\/stuecke\/demo-egmont(\?|$)/);
	// The button leads to the Hörbeispiel under its tab, where the clean link plays (#479).
	await page.getByRole('button', { name: 'Anhören' }).click();
	await expect(page.locator('#hoerbeispiel')).toBeVisible();
	const card = page.locator('#hoerbeispiel');
	await expect(card.getByRole('link', { name: 'Auf YouTube öffnen' })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
});

test('the Besetzung read from the score flags an instrument without a part (#249)', async ({ page }) => {
	await open(page, '/stuecke/demo-egmont/bearbeiten');
	await page.getByRole('button', { name: 'Automatisch ausfüllen' }).click();
	// The names at the left of the score, Italian as scores print them, in the orchestra's words,
	// found for the empty Besetzung: listed to check, nothing in the form yet.
	const picks = page.getByRole('group', { name: 'Gefunden – bitte prüfen' });
	const pick = picks.locator('label').filter({ hasText: 'Piccolo; Flöte 1 & 2; Oboe 1 & 2' });
	await expect(pick.getByRole('checkbox')).toBeChecked();
	// Only the Besetzung is taken over; whatever else was found is unticked.
	for (const box of await picks.locator('label').filter({ hasNotText: 'Piccolo' }).getByRole('checkbox').all()) await box.uncheck();
	await picks.getByRole('button', { name: '1 übernehmen' }).click();
	await expect(page.getByText('Vorschlag (aus Partitur und Stimmen) – stimmt das?')).toBeVisible();
	// Taken over into the instrument picker, one chip per instrument.
	const besetzung = page.getByRole('group', { name: 'Besetzung' });
	await expect(besetzung).toContainText('Piccolo');
	await expect(besetzung).toContainText('Flöte 1 & 2');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page).toHaveURL(/\/stuecke\/demo-egmont(\?|$)/);
	// No piccolo part in the archive; the double bass has its own gap (FEHLT) and isn't named twice.
	// The seating plan rings it and names it underneath.
	const missing = page.getByText(/^Ohne Stimme im Archiv:/);
	await expect(missing).toContainText('Piccolo');
	await expect(missing).not.toContainText('Kontrabass');
	await open(page, '/fehlende-stimmen');
	await expect(page.getByText('laut Besetzung, keine Stimme')).toBeVisible();
});

test('every score read at once, counted by text layer, and taken over (#249)', async ({ page }) => {
	// Reading eight scores, the scans by text recognition, is slower than a click.
	test.setTimeout(60_000);
	await open(page, '/fehlende-stimmen');
	const run = page.locator('.run');
	await run.getByRole('button', { name: 'Partituren lesen' }).click();
	// Text recognition of the scans takes its time.
	await expect(run.getByRole('button', { name: '1 Besetzung übernehmen' })).toBeVisible({ timeout: 25_000 });
	// Eine kleine Nachtmusik has its Besetzung already (#506), so eight are left to read.
	await expect(run.locator('.stats')).toContainText('8 mit Textebene');
	await expect(run.getByRole('textbox', { name: 'Egmont Ouvertüre' })).toHaveValue(/^Piccolo; Flöte 1 & 2/);
	await run.getByRole('button', { name: '1 Besetzung übernehmen' }).click();
	await expect(run.getByText('1 Besetzung gespeichert.')).toBeVisible();
	await expect(page.getByText('laut Besetzung, keine Stimme')).toBeVisible();
});

test('several composers, separated by commas', async ({ page }) => {
	await open(page, '/stuecke/demo-egmont/bearbeiten');
	await page.getByLabel('Komponist', { exact: true }).fill('Beethoven ,Mozart;');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page).toHaveURL(/\/stuecke\/demo-egmont(\?|$)/);
	// Each composer links to their works; the Mozart list now has Egmont too.
	const eyebrow = page.locator('.hero .eyebrow');
	await expect(eyebrow.getByRole('link', { name: 'Beethoven' })).toBeVisible();
	await eyebrow.getByRole('link', { name: 'Mozart' }).click();
	await expect(page).toHaveURL(/komponist=Mozart/);
	await expect(page.getByRole('link', { name: /Egmont Ouvertüre/ })).toBeVisible();
	await expect(page.getByRole('link', { name: /Eine kleine Nachtmusik/ })).toBeVisible();
});

test('settings: colour and features for everyone (#75, #134)', async ({ page }) => {
	await open(page, '/einstellungen');
	await page.getByLabel(/Standardfarbe/).uncheck();
	await page.getByRole('textbox', { name: 'Akzentfarbe' }).fill('#0f766e');
	await page.getByRole('checkbox', { name: /Leihmaterial/ }).uncheck();
	await page.getByRole('button', { name: 'Speichern', exact: true }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand'))).toBe('#0f766e');
	const response = await page.goto('/leihmaterial');
	expect(response?.status()).toBe(404);
});

test('an instrument with the orchestra’s own name (#143)', async ({ page }) => {
	await open(page, '/einstellungen');
	await page.getByText('Instrumente', { exact: true }).click();
	await page.getByLabel('In der App: Viola').fill('Viola');
	await page.getByRole('button', { name: 'Instrumente speichern' }).click();
	await expect(page.getByText('Gespeichert. Gilt sofort für alle.')).toBeVisible();
	await open(page, '/meine-noten?instrument=Viola');
	await expect(page.getByText('Bratsche')).toHaveCount(0);
});

test('quick search jumps to a piece and to a page', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('button', { name: 'Suchen', exact: true }).click();
	const search = page.getByRole('combobox', { name: 'Schnellsuche' });
	await search.fill('egmont');
	await expect(page.getByRole('option', { name: /Egmont/ })).toBeVisible();
	await search.press('Enter');
	await expect(page).toHaveURL(/\/stuecke\/demo-egmont/);

	await page.keyboard.press('Control+k');
	await search.fill('kalender');
	await search.press('Enter');
	await expect(page).toHaveURL(/\/kalender$/);

	// What sits inside a page is found too, also by another word for it.
	await page.keyboard.press('Control+k');
	await search.fill('zufall');
	await expect(page.getByRole('option', { name: /Zufallsstück spielen/ })).toBeVisible();
	await search.press('Enter');
	await expect(page).toHaveURL(/\/ueben\/[^/]+\?zufall=/);
});

test('picking an instrument from the grid (#165)', async ({ page }) => {
	await open(page, '/meine-noten');
	const change = page.getByRole('button', { name: 'Ändern' });
	if (await change.isVisible()) await change.click();
	await page.getByRole('button', { name: /^Instrument/ }).first().click();
	await page.getByRole('searchbox', { name: 'Instrument suchen …' }).fill('cello');
	await page.getByRole('button', { name: 'Cello', exact: true }).click();
	await page.locator('form.picker').getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await expect(page.locator('.chip')).toContainText('Cello');
	// Focus goes back to "Ändern", not to the page (#509).
	await expect(page.getByRole('button', { name: 'Ändern' })).toBeFocused();
});

test('picking the part for a concert doesn’t say I’m coming (#505)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/meine-noten');
	// Mia plays Geige II; Geige I too now.
	await page.getByRole('button', { name: 'Ändern' }).click();
	// The box is drawn over the hidden checkbox; the checkbox takes the click.
	await page.locator('form.picker input[name="number"][value="0:1"]').check({ force: true });
	await page.locator('form.picker').getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	// One picker for the concert; the pieces' own are folded while they're the same.
	await expect(page.getByRole('button', { name: 'In diesem Stück anders …' }).first()).toBeVisible();
	await page.locator('form.playing').getByText('Geige I', { exact: true }).click();
	await expect(page.getByText('Gemerkt. Zu- oder absagen kannst du beim Konzert.')).toBeVisible();
	await expect(page.locator('a.part', { hasText: 'Geige II' })).toHaveCount(0);
	await open(page, '/kalender/demo-herbstkonzert');
	await expect(page.getByRole('button', { name: 'Ich komme' })).not.toHaveAttribute('aria-pressed', 'true');
});

test('planning a concert: one row per area, unfolded where a link or a return asks for it', async ({ page }) => {
	await open(page, '/kalender/demo-herbstkonzert?planung');
	const area = (name: string) => page.getByRole('button', { name, exact: true });
	// What's open is a link at once; forms and tables wait for a tap.
	await expect(page.getByRole('link', { name: 'Bei 2 Stücken fehlen Stimmen oder Seiten' })).toBeVisible();
	await expect(page.getByLabel('Veranstalter')).toBeHidden();
	await area('Mitwirkende').click();
	await expect(page.getByLabel('Veranstalter')).toBeVisible();
	for (const name of ['Programm', 'Proben', 'Noten', 'Website', 'Drucken']) await area(name).click();
	await expectAccessible(page);
	await area('Drucken').click();
	await expect(page.getByRole('link', { name: 'Musikfolge (GEMA)' })).toBeHidden();
	// Back from a page of the planning, its area is open again.
	await page.getByRole('link', { name: 'Probenplan bearbeiten' }).click();
	await page.getByRole('link', { name: 'Abbrechen' }).click();
	await expect(area('Proben')).toHaveAttribute('aria-expanded', 'true');
	await expect(area('Noten')).toHaveAttribute('aria-expanded', 'false');
	// The website's list of gaps links to a field: its row is open, the cursor in it.
	await open(page, '/kalender/demo-herbstkonzert?planung&website=textEn#website');
	await expect(page.getByLabel('Text (englisch)')).toBeFocused();
	// A link to the piece wishes unfolds them in the editor.
	await open(page, '/kalender/demo-herbstkonzert/programm#vorschlaege');
	await expect(page.getByRole('heading', { name: 'Gewünscht' })).toBeVisible();
	await expectAccessible(page);
});

test('the current programme in Drive follows the programme (#60)', async ({ page }) => {
	// Planners keep it under "Planung". EO and A play this concert, each with its own programme
	// and folder; the finale they play together is in both.
	await open(page, '/kalender/demo-herbstkonzert?planung=programm');
	const drive = page.locator('form.drive').first();
	const driveA = page.locator('form.drive').last();
	await expect(drive).toContainText('4 von 5 Stücken');
	await expect(driveA).toContainText('Noch kein Programmordner für A');
	// Changing EO's own pieces syncs EO's folder only; A's is made by its own button.
	await open(page, '/kalender/demo-herbstkonzert/programm?orchester=EO');
	const piece = page.locator('.entries li', { hasText: 'Eine kleine Nachtmusik' });
	await piece.getByRole('button', { name: /anpassen$/ }).click();
	await piece.getByRole('button', { name: 'Entfernen' }).click();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Auch im Drive-Ordner »Aktuelles Programm« abgeglichen.')).toBeVisible();
	// Saving leads back to the planning, with the programme's row still open.
	await expect(drive).toContainText('Alle 4 Stücke');
	await expect(driveA).toContainText('Noch kein Programmordner für A');
	await drive.getByRole('button', { name: 'Abgleichen' }).click();
	await expect(drive).toContainText('Abgeglichen: 0 ergänzt, 0 herausgenommen.');
	await driveA.getByRole('button', { name: 'Abgleichen' }).click();
	await expect(driveA).toContainText('Abgeglichen: 3 ergänzt, 0 herausgenommen.');
});

test('a date poll from start to calendar (#95)', async ({ page }) => {
	await open(page, '/termine');
	await page.getByText('Neue Umfrage').click();
	await page.getByLabel('Worum geht es?').fill('Sommerfest');
	const dates = page.locator('input[name="date"]');
	await dates.nth(0).fill('2027-07-03');
	await dates.nth(1).fill('2027-07-10');
	await page.locator('input[name="start"]').nth(1).fill('18:00');
	await page.getByRole('checkbox', { name: 'Orga' }).check();
	await page.getByRole('button', { name: 'Umfrage starten' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Sommerfest' })).toBeVisible();

	await page.getByRole('group', { name: /10\. Juli 2027/ }).getByRole('radio', { name: 'Ja' }).check();
	await page.getByRole('group', { name: /3\. Juli 2027/ }).getByRole('radio', { name: 'Vielleicht' }).check();
	await page.getByRole('button', { name: 'Antwort speichern' }).click();
	await expect(page.getByText('Antwort gespeichert.')).toBeVisible();
	await expect(page.getByText('Bester Termin')).toBeVisible();

	// The best date is ticked; a second one can join it (#209).
	await expect(page.getByRole('checkbox', { name: /Nehmen \(Samstag, 10\. Juli 2027/ })).toBeChecked();
	await page.getByRole('checkbox', { name: /Nehmen \(Samstag, 3\. Juli 2027/ }).check();
	await page.getByRole('button', { name: 'Mit 2 Terminen abschließen' }).click();
	const links = page.getByRole('link', { name: /In Google Kalender eintragen/ });
	await expect(links).toHaveCount(2);
	await expect(links.nth(1)).toHaveAttribute('href', /dates=20270710T180000/);
});

test('a date poll answered from a personal link, without signing in', async ({ page }) => {
	await open(page, '/termine');
	await page.getByRole('link', { name: /Probenwochenende/ }).click();
	await expect(page.getByRole('heading', { name: 'Links zum Antworten' })).toBeVisible();
	const poll = page.url();
	await page.evaluate(() => {
		navigator.clipboard.writeText = async (text) => void (document.documentElement.dataset.copied = text);
	});
	await page.getByRole('button', { name: 'Link kopieren für Tim Trompeter' }).click();
	const link = (await page.locator('html').getAttribute('data-copied'))!;

	// Mia isn't asked, so the poll itself is closed to her; Tim's link opens it all the same.
	await switchRole(page, 'mitglied');
	expect((await page.goto(poll))?.status()).toBe(404);
	await open(page, link);
	await expect(page.getByText('Danke, Tim!')).toBeVisible();
	await expect(page.getByRole('navigation')).toHaveCount(0);
	await expect(page.getByText('David Dirigent')).toHaveCount(0);
	await expectAccessible(page);
	await page.getByRole('link', { name: 'Antwort ändern' }).click();
	await expect(page.getByText('Tim, wann kannst du?')).toBeVisible();
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Alle auf Ja' }).click();
	await page.getByLabel('Kommentar (optional)').fill('Jetzt doch');
	await page.getByRole('button', { name: 'Antwort speichern' }).click();
	await expect(page.getByText('Danke, Tim!')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Antwort ändern' })).toBeVisible();

	await switchRole(page, 'verwaltung');
	await open(page, poll);
	await expect(page.getByRole('row', { name: /Tim Trompeter/ })).toContainText('Jetzt doch');
});

test('a note on a piece reaches the section’s Meine Noten (#125)', async ({ page }) => {
	await open(page, '/stuecke/demo-morgenstimmung');
	await page.getByText('Hinweis hinzufügen').click();
	await page.getByRole('textbox', { name: 'Hinweis' }).fill('Takt 12 bis 20 nur die Hälfte der Geigen');
	await page.locator('select[name="section"]').selectOption('Streicher');
	await page.getByRole('button', { name: 'Speichern', exact: true }).click();
	await expect(page.getByText('Hinweis gespeichert.')).toBeVisible();
	await expect(page.getByText('Für Streicher').first()).toBeVisible();
	// Mia plays Geige II: the note shows next to her part.
	await resetDemo(page, 'mitglied');
	await open(page, '/meine-noten');
	await expect(page.getByText('Takt 82–96: Bogen ab Saite, kurz und leicht.').first()).toBeVisible();
	await open(page, '/meine-noten?instrument=Flöte');
	await expect(page.getByText('Takt 82–96: Bogen ab Saite, kurz und leicht.')).toHaveCount(0);
	await expect(page.getByText('Ohne Wiederholung der Exposition').first()).toBeVisible();
});

test('a rehearsal note shows on the start page until the next rehearsal (#145)', async ({ page }) => {
	await open(page, '/kalender/demo-probe-2');
	await page.getByRole('button', { name: 'Notiz bearbeiten' }).click();
	await page.getByRole('textbox', { name: 'Zum Üben' }).fill('Egmont ab Buchstabe C langsam');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Notiz gespeichert.')).toBeVisible();
	await open(page, '/');
	await expect(page.getByText(/Aus der Probe am/)).toBeVisible();
	await expect(page.getByText('Egmont ab Buchstabe C langsam')).toBeVisible();
	// Before the next rehearsal, its page says what to prepare.
	await open(page, '/kalender/demo-probe-3');
	await expect(page.getByRole('heading', { name: /Aus der letzten Probe/ })).toBeVisible();
	await expect(page.getByText('Egmont ab Buchstabe C langsam')).toBeVisible();
});

test('a member downloads their own data (#158)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/profil/daten');
	const download = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Meine Daten herunterladen' }).click();
	const file = await download;
	expect(file.suggestedFilename()).toBe('meine-daten-mia-example-org.json');
	const body = await (await page.request.get('/profil/daten.json')).json();
	expect(body.email).toBe('mia@example.org');
	expect(body.data['Mitglieder'][0]['Name']).toBe('Mia Beispiel');
	// Who else gave a wish a +1 stays out.
	expect(JSON.stringify(body)).not.toContain('lea@example.org');
	// What they wrote into the Kummerkasten is theirs too.
	await open(page, '/kummerkasten');
	await page.getByLabel('Betreff').fill('Lautstärke');
	await page.getByRole('textbox', { name: 'Nachricht' }).fill('Die Bläser sind zu laut.');
	await page.getByRole('button', { name: 'Abschicken' }).click();
	await expect(page.getByText('Abgeschickt.')).toBeVisible();
	const after = await (await page.request.get('/profil/daten.json')).json();
	expect(after.data['Kummerkasten']).toEqual([expect.objectContaining({ Betreff: 'Lautstärke', Von: 'Du', Nachricht: 'Die Bläser sind zu laut.' })]);
});

test('a borrower asks to keep an instrument longer, and hears yes (#549)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/profil/leihinstrumente');
	const mine = page.locator('#leihinstrumente');
	await mine.getByText('Länger behalten').click();
	await mine.getByLabel('Behalten bis').fill('2031-07-15');
	await mine.getByLabel('Warum?').fill('Für die Musikschule');
	await mine.getByRole('button', { name: 'Anfragen' }).click();
	await expect(mine.getByText('noch keine Antwort')).toBeVisible();

	// It waits for whoever looks after the instruments, though the loan itself isn't due yet.
	await switchRole(page, 'verwaltung');
	await open(page, '/zu-erledigen');
	await page.getByRole('link', { name: /Violine 3\/4/ }).click();
	await expect(page.getByText('Für die Musikschule')).toBeVisible();
	await page.getByRole('button', { name: 'Einverstanden' }).click();
	await expect(page.getByText('Neues Rückgabedatum')).toContainText('2031');
	await expect(page.getByRole('button', { name: 'Einverstanden' })).toBeHidden();

	await switchRole(page, 'mitglied');
	await open(page, '/profil/leihinstrumente');
	await expect(mine).toContainText('2031');
	await expect(mine.getByText('noch keine Antwort')).toBeHidden();
});

test('a borrower confirms the instrument, and a check is entered with its cost (#296)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/profil/leihinstrumente');
	const mine = page.locator('#leihinstrumente');
	await expect(mine).toContainText('kleiner Kratzer an der Zarge');
	await mine.locator('form.receipt').getByRole('button').click();
	await expect(mine.locator('form.receipt')).toBeHidden();
	await expectAccessible(page);

	await switchRole(page, 'verwaltung');
	await open(page, '/leihinstrumente');
	await expect(page.locator('.chip.due-soon', { hasText: 'Durchsicht fällig' })).toHaveCount(1);
	await page.getByRole('link', { name: /Viola/ }).click();
	const care = page.getByRole('region', { name: 'Reparatur und Pflege' });
	await expect(care).toContainText('153,50');
	await care.locator('summary').click();
	await care.locator('input[name=what]').fill('Steg gerichtet');
	await care.locator('select[name=kind]').selectOption('check');
	await care.locator('input[name=cost]').fill('46,50');
	await care.locator('form.grid button').click();
	await expect(care).toContainText('200,00');
	// The check that was due is done.
	await expect(page.locator('.chip.due-soon', { hasText: 'Durchsicht fällig' })).toHaveCount(0);
	await expectAccessible(page);
});

test('a photo of the condition, seen by the keeper and the borrower only (#296)', async ({ page }) => {
	await resetDemo(page, 'verwaltung');
	await open(page, '/leihinstrumente');
	await page.getByRole('link', { name: /Violine 3\/4/ }).first().click();
	const photos = page.getByRole('region', { name: 'Fotos vom Zustand' });
	await photos.locator('summary').click();
	await photos.locator('input[type=file]').setInputFiles('static/logo.png');
	await photos.getByLabel('Was ist zu sehen?').fill('Kratzer an der Zarge');
	await photos.getByRole('button', { name: '1 Foto hochladen' }).click();
	const shown = photos.getByRole('img', { name: 'Kratzer an der Zarge' });
	await expect(shown).toBeVisible();
	await expectAccessible(page);
	const src = (await shown.getAttribute('src'))!;
	expect((await page.request.get(src)).headers()['content-type']).toBe('image/jpeg');

	// The borrower sees it on their profile (who doesn't: lending-photos.test.ts).
	await switchRole(page, 'mitglied');
	await open(page, '/profil/leihinstrumente');
	await expect(page.locator('#leihinstrumente').getByRole('img', { name: 'Kratzer an der Zarge' })).toBeVisible();
	await expectAccessible(page);
});

test('what the website lacks about a concert is one click from its field (#640)', async ({ page }) => {
	await open(page, '/verwaltung');
	const missing = page.getByRole('list', { name: 'Herbstkonzert: fehlt noch auf der Website' });
	await expect(missing.getByRole('link', { name: 'Eintritt' })).toHaveCount(0);
	await missing.getByRole('link', { name: 'Englischer Text' }).click();
	const text = page.getByLabel('Text (englisch)');
	await expect(text).toBeFocused();
	await text.fill('An evening with Beethoven.');
	await page.locator('#website').getByRole('button', { name: 'Speichern' }).click();
	await expect(page.locator('#website').getByRole('status')).toHaveText('Gespeichert');

	await open(page, '/website');
	await expect(missing.getByRole('link', { name: 'Text', exact: true })).toBeVisible();
	await expect(missing.getByRole('link', { name: 'Englischer Text' })).toHaveCount(0);
});

test('a member signs out on all other devices (#637)', async ({ page }) => {
	await open(page, '/profil/anmeldung');
	page.once('dialog', (dialog) => void dialog.accept());
	await page.getByRole('button', { name: 'Auf allen Geräten abmelden' }).click();
	await expect(page.getByText('Alle anderen Geräte müssen sich neu anmelden.')).toBeVisible();
	await expectAccessible(page);
});

test('an editor changes a text of the website, and takes it back', async ({ page }) => {
	const outline = { revision: 'e2e', pages: [{ id: 'orchester', title: 'Orchester', texts: [{ key: 'orchester.lead', de: 'Viele fangen klein an.', en: 'Many start small.' }] }] };
	// The website sends its texts itself, from Worker to Worker.
	expect((await page.request.put('/api/website-texte', { data: outline })).status()).toBe(204);
	await open(page, '/website');
	await page.getByRole('button', { name: /^Bearbeiten: Viele fangen/ }).click();
	await page.getByRole('textbox', { name: 'Deutsch', exact: true }).fill('Alle fangen klein an.');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await expect(page.getByText('Passt der englische noch?')).toBeVisible();
	const texts = async () => (await (await page.request.get('/api/website-texte')).json()).texts;
	expect(await texts()).toEqual({ 'orchester.lead': { de: 'Alle fangen klein an.' } });
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Vorherige Fassung' }).click();
	await expect(page.getByText('Viele fangen klein an.')).toBeVisible();
	expect(await texts()).toEqual({});

	// Members without the right don't get there.
	await switchRole(page, 'mitglied');
	expect((await page.request.get('/website')).status()).toBe(403);
});

test('an editor ticks the instruments the website asks for', async ({ page }) => {
	const outline = { revision: 'e2e', pages: [{ id: 'mitspielen', title: 'Mitspielen', texts: [{ key: 'mitspielen.lead', de: 'Komm dazu.', en: 'Join us.' }] }] };
	expect((await page.request.put('/api/website-texte', { data: outline })).status()).toBe(204);
	const wanted = async () => (await (await page.request.get('/api/gesucht')).json()).wanted;
	expect(await wanted()).toEqual([]);
	await open(page, '/website');
	await page.getByText('Gerade suchen wir besonders').click();
	await page.getByRole('group').getByRole('checkbox', { name: 'Bratsche' }).first().check();
	await page.getByRole('group').getByRole('checkbox', { name: 'Fagott', exact: true }).first().check();
	await expectAccessible(page);
	await page.getByRole('region', { name: 'Gerade suchen wir besonders' }).getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	expect((await wanted()).map((seat: { instrument: string }) => seat.instrument)).toEqual(['Fagott', 'Bratsche']);
});

test('a planner opens a rehearsal of the grown-ups to visitors of the website', async ({ page }) => {
	const invited = async () => (await (await page.request.get('/api/offene-proben')).json()).rehearsals;
	expect(await invited()).toEqual([]);
	await open(page, '/kalender/demo-probe-weihnacht-1');
	await page.getByRole('button', { name: 'Auf der Website einladen' }).click();
	await expect(page.getByText('Steht auf der Website')).toBeVisible();
	await expectAccessible(page);
	expect(await invited()).toMatchObject([{ id: 'demo-probe-weihnacht-1', orchestras: ['EO'] }]);
	await page.getByRole('button', { name: 'Wieder schließen' }).click();
	await expect(page.getByText('Nur für Mitglieder')).toBeVisible();
	expect(await invited()).toEqual([]);

	// Where young players take part, there is nothing to open.
	await open(page, '/kalender/demo-probe-a');
	await expect(page.getByRole('heading', { name: 'Offene Probe' })).toHaveCount(0);
});

test('an editor clicks a text in the website itself and sees the change while typing', async ({ page }) => {
	const outline = {
		revision: 'e2e-live',
		url: 'https://website.test',
		pages: [
			{ id: 'start', title: 'Startseite', texts: [{ key: 'home.lead', de: 'Musik seit 1969.', en: 'Music since 1969.' }] },
			{ id: 'orchester', title: 'Orchester', texts: [{ key: 'orchester.lead', de: 'Viele fangen klein an.', en: 'Many start small.' }] }
		]
	};
	expect((await page.request.put('/api/website-texte', { data: outline })).status()).toBe(204);
	// The website's side of the conversation (its src/lib/live/editor.ts), as little as this takes.
	const website = `<p id="lead">…</p><script>
		const lead = document.getElementById('lead');
		const tell = (message) => parent.postMessage(message, '*');
		window.heard = [];
		addEventListener('message', ({ data }) => {
			window.heard.push(data);
			if (data.live === 'state') lead.textContent = data.texts['home.lead'].de;
			if (data.live === 'text' && data.key === 'home.lead') lead.textContent = data.de;
			if (data.live === 'go') document.title = data.page + ' ' + data.lang, document.body.dataset.page = data.page;
		});
		lead.onclick = () => tell({ live: 'select', kind: 'text', key: 'home.lead' });
		tell({ live: 'ready' });
	</script>`;
	await page.route('https://website.test/**', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: website }));
	await open(page, '/website');
	const site = page.frameLocator('iframe');
	await site.getByText('Musik seit 1969.').click();
	await page.getByLabel('Deutsch', { exact: true }).fill('Musik für alle.');
	await expect(site.getByText('Musik für alle.')).toBeVisible();
	const texts = async () => (await (await page.request.get('/api/website-texte')).json()).texts;
	expect(await texts()).toEqual({});
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Änderung speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	expect(await texts()).toEqual({ 'home.lead': { de: 'Musik für alle.' } });
	await page.getByRole('button', { name: 'Vorherige Fassung' }).click();
	await expect(site.getByText('Musik seit 1969.')).toBeVisible();
	await page.getByRole('button', { name: 'Orchester', exact: true }).click();
	await expect(site.locator('body')).toHaveAttribute('data-page', 'orchester');
	// In the words docs/openapi.yaml promises the website.
	const heard = await site.locator('body').evaluate(() => (window as unknown as { heard: { live: string }[] }).heard);
	expect(new Set(heard.map(({ live }) => live))).toEqual(new Set(['state', 'go', 'text', 'select']));
	expect(heard.flatMap((message) => problemsOf('LiveToWebsite', message))).toEqual([]);

	// The same texts without the preview.
	await page.getByRole('radio', { name: 'Liste' }).click();
	await expect(page.getByRole('button', { name: /^Bearbeiten: Viele fangen/ })).toBeVisible();
});

test('an album photo takes a place on the website, with its photographer', async ({ page }) => {
	const outline = { revision: 'e2e', pages: [{ id: 'start', title: 'Startseite', texts: [], photos: [{ key: 'start.band', label: 'Das ganze Orchester' }] }] };
	expect((await page.request.put('/api/website-texte', { data: outline })).status()).toBe(204);
	const photos = async () => (await (await page.request.get('/api/website-texte')).json()).photos;
	await open(page, '/fotos');
	await page.locator('a[href^="/fotos/termin/"]').first().click();
	// The list of albums has photos to tap as well: only once the album is open.
	await expect(page).toHaveURL(/\/fotos\/termin\//);
	await page.getByRole('button', { name: /^Foto 1 von/ }).click();
	const box = page.getByRole('dialog');
	await box.getByRole('textbox', { name: 'Wer hat fotografiert?' }).fill('Jan Foto');
	await box.getByRole('button', { name: 'Auf die Website' }).click();
	await expect(box.getByRole('button', { name: 'Von der Website nehmen' })).toBeVisible();

	await open(page, '/website');
	await page.getByRole('button', { name: 'Foto aussuchen: Das ganze Orchester' }).click();
	await page.getByRole('radio').first().check();
	await page.getByLabel('Was ist zu sehen? (Deutsch)').fill('Schlussapplaus');
	await page.getByLabel('Was ist zu sehen? (Englisch)').fill('Final applause');
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	expect(await photos()).toMatchObject({ 'start.band': { credit: 'Jan Foto', de: 'Schlussapplaus', focus: 'center' } });
	await page.getByRole('button', { name: 'Ursprüngliches Bild' }).click();
	await expect(page.getByText('Hier ist das Bild, mit dem die Website gebaut wurde.')).toBeVisible();
	expect(await photos()).toEqual({});
});

test('photos that did not arrive stay selected, to send again', async ({ page }) => {
	await open(page, '/fotos');
	await page.locator('a[href^="/fotos/termin/"]').first().click();
	await page.locator('#hochladen input[type="file"]').setInputFiles(['static/logo.png', 'static/favicon.png']);
	// The storage fails after the first photo; the demo's never does, so the answer is played here.
	await page.route(/\/upload/, (route) =>
		route.fulfill({ json: { type: 'success', status: 200, data: '[{"uploaded":1,"missed":1,"approved":2},1,true]' } })
	);
	await page.getByRole('button', { name: '2 Fotos hochladen' }).click();
	await expect(page.getByRole('alert')).toHaveText(/Nur 1 von 2 Fotos sind angekommen/);
	await page.unroute(/\/upload/);
	await page.getByRole('button', { name: '1 Foto hochladen' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Foto hochgeladen.' })).toBeVisible();
	await expect(page.locator('#hochladen .previews')).toHaveCount(0);
});

test('a whole orchestra joins with one link, and the admin approves each person', async ({ page, browser, baseURL }) => {
	await resetDemo(page);
	await open(page, '/admin');
	await page.getByText('Per Link einladen').click();
	await page.getByRole('button', { name: 'Link und QR-Code erzeugen' }).click();
	await expect(page.getByRole('img', { name: 'QR-Code zum Eintragen' }).first()).toBeVisible();
	const link = await page.getByRole('textbox', { name: 'Ein ganzes Orchester einladen' }).inputValue();
	expect(link).toContain('/auth/einladung/');

	const context = await browser.newContext({ baseURL });
	const phone = await context.newPage();
	await open(phone, new URL(link).pathname);
	await phone.getByLabel('Vor- und Nachname').fill('Gerda Gruppe');
	await phone.locator('.chooser .trigger').first().click();
	await phone.locator('.tile[data-name="Geige"]').first().click();
	await phone.getByLabel('E-Mail-Adresse').fill('gerda@example.org');
	await phone.locator('input[name="password"]').fill('ein langes Passwort 42');
	await phone.locator('input[name="repeat"]').fill('ein langes Passwort 42');
	await phone.getByRole('button', { name: 'Eintragen', exact: true }).click();
	await expect(phone.getByRole('heading', { name: 'Du bist eingetragen!' })).toBeVisible();
	await context.close();

	await open(page, '/admin');
	const request = page.getByRole('listitem').filter({ hasText: 'Gerda Gruppe' });
	await expect(request).toContainText('Per Gruppenlink eingetragen');
	await request.getByRole('button', { name: 'Freischalten' }).click();
	await expect(request.getByRole('button', { name: 'Freischalten' })).toHaveCount(0);
	await expect(page.getByRole('listitem').filter({ hasText: 'Gerda Gruppe' })).toContainText('Geige');
});

test('a member answers every open date at once, and is away for a while (#569)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/kalender');
	await page.getByRole('link', { name: /Termine warten auf deine Antwort/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Termine beantworten' })).toBeVisible();
	const dates = page.getByRole('group').filter({ has: page.getByRole('radio') });
	const all = await dates.count();
	await page.getByRole('button', { name: 'Alle offenen zusagen' }).click();
	await expect(page.getByRole('radio', { name: 'Ich komme', checked: true })).toHaveCount(all);

	// Away on the first date only: that one turns to a no.
	await page.getByText('Ich bin länger weg').click();
	const first = (await page.getByLabel('Von').getAttribute('min'))!;
	await page.getByLabel('Von').fill(first);
	await page.getByLabel('Bis').fill(first);
	await page.getByRole('button', { name: 'Absagen eintragen' }).click();
	await expect(dates.first().getByRole('radio', { name: 'Ich kann nicht' })).toBeChecked();
	await expectAccessible(page);
	await page.getByRole('button', { name: /Antworten speichern/ }).click();
	await expect(page.getByText('Antworten sind gespeichert.')).toBeVisible();

	await open(page, '/kalender');
	await expect(page.getByRole('listitem').getByText('Antwort fehlt')).toHaveCount(0);
	await expect(page.getByRole('listitem').getByText('Abgesagt')).toHaveCount(1);
});

test('what to know on the concert day: written once, seen by members (#570)', async ({ page }) => {
	await open(page, '/kalender/demo-herbstkonzert');
	const card = page.getByRole('region', { name: 'Gut zu wissen' });
	await expect(card).toContainText('bis 16:15 Uhr · Bühneneingang, Hofseite');
	await card.getByText('Ändern').click();
	await card.getByLabel('Da sein bis').fill('16:30');
	await card.getByLabel('Kleidung').fill('Schwarz mit rotem Schal');
	await card.getByRole('button', { name: 'Speichern' }).click();
	await expect(card.getByText('Gespeichert.')).toBeVisible();
	await expectAccessible(page);

	await switchRole(page, 'mitglied');
	await open(page, '/');
	// Weeks ahead the start page keeps to the concert's name and day; the rest is on its page.
	await expect(page.getByRole('heading', { name: 'Danach' })).toBeVisible();
	await expect(page.getByText('Schwarz mit rotem Schal')).toHaveCount(0);
	await open(page, '/kalender/demo-herbstkonzert');
	await expect(card).toContainText('Schwarz mit rotem Schal');
	await expect(card).toContainText('bis 16:30 Uhr');
	await expect(card.getByText('Ändern')).toHaveCount(0);
});

test('an organiser publishes a trip for the website, and withdraws it (#334)', async ({ page }) => {
	await resetDemo(page, 'verwaltung');
	const feed = async () => (await page.request.get('/api/fahrten')).json();
	expect((await feed()).upcoming).toEqual([]);
	await open(page, '/fahrten');
	await page.getByRole('link', { name: /Probenwochenende Haltern/ }).click();
	const box = page.locator('details.website');
	await box.locator('summary').click();
	await box.getByLabel('Text (deutsch)').fill('Drei Tage voller Musik.');
	await box.getByRole('button', { name: 'Veröffentlichen' }).click();
	await expect(box.getByRole('status')).toBeVisible();
	await expectAccessible(page);
	const [trip] = (await feed()).upcoming;
	expect(trip).toMatchObject({ title: 'Probenwochenende Haltern', kind: 'probenfahrt', text: { de: 'Drei Tage voller Musik.' }, concerts: [] });
	// Where the young players stay isn't told unless the organiser ticks it.
	expect(JSON.stringify(trip)).not.toContain('Jugendherberge');
	await box.getByRole('button', { name: 'Zurückziehen' }).click();
	await expect(box).toContainText('nicht veröffentlicht');
	expect((await feed()).upcoming).toEqual([]);
});

test('past trips read like a travel diary', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/fahrten');
	await expect(page.getByRole('heading', { name: 'Unser Reisetagebuch' })).toBeVisible();
	const post = page.getByRole('link', { name: /Florenz 2024/ });
	await expect(post).toContainText('Fünf Tage in der Toskana');
	await expectAccessible(page);
	await post.click();
	await expect(page.getByRole('heading', { name: 'So war’s' })).toBeVisible();
	// Nobody signs up for what is over.
	await expect(page.getByRole('heading', { name: 'Deine Anmeldung' })).toHaveCount(0);
	await expectAccessible(page);
});

test("a planner isn't asked about another orchestra's rehearsal, but can answer", async ({ page }) => {
	await resetDemo(page, 'verwaltung');
	await open(page, '/kalender/demo-probe-a');
	await expect(page.getByText('Dieser Termin ist für A.')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Bist du dabei?' })).toHaveCount(0);
	await expectAccessible(page);
	await page.getByText('Trotzdem antworten').click();
	await page.getByRole('button', { name: 'Ich komme' }).click();
	await expect(page.getByRole('heading', { name: 'Bist du dabei?' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Ich komme' })).toHaveAttribute('aria-pressed', 'true');
});

test("an organiser isn't asked to come on another orchestra's trip, but can", async ({ page }) => {
	await resetDemo(page, 'verwaltung');
	await open(page, '/fahrten');
	await page.locator('details.new > summary').click();
	const form = page.locator('details.new form');
	const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
	await form.locator('[name=title]').fill('Fahrt des B-Orchesters');
	await form.getByLabel('Erster Tag').fill(day(40));
	await form.getByLabel('Letzter Tag').fill(day(42));
	await form.locator('[name=orchestra][value=B]').check({ force: true });
	await form.getByRole('button', { name: 'Fahrt anlegen' }).click();

	await expect(page.getByRole('heading', { name: 'Deine Anmeldung' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Fährst du mit?' })).toHaveCount(0);
	await expect(page.getByText('Diese Fahrt ist für B.')).toBeVisible();
	await expectAccessible(page);

	await open(page, '/fahrten');
	await expect(page.getByRole('link', { name: /Fahrt des B-Orchesters/ })).not.toContainText('Deine Antwort fehlt');
	// The trip for everyone still waits for an answer.
	await expect(page.getByRole('link', { name: /Probenwochenende Haltern/ })).toContainText('Deine Antwort fehlt');

	await page.getByRole('link', { name: /Fahrt des B-Orchesters/ }).click();
	await page.getByText('Trotzdem mitfahren').click();
	await page.getByRole('button', { name: 'Ich fahre mit' }).click();
	await expect(page.getByText('Du bist angemeldet.')).toBeVisible();
});

test('an old trip needs no more than its year', async ({ page }) => {
	await resetDemo(page, 'verwaltung');
	await open(page, '/fahrten');
	await page.locator('details.new > summary').click();
	const form = page.locator('details.new form');
	await form.locator('[name=title]').fill('Konzertreise nach China');
	await form.getByLabel('Erster Tag').fill('2001');
	await form.locator('[name=stopPlace]').fill('Peking');
	await expectAccessible(page);
	await form.getByRole('button', { name: 'Fahrt anlegen' }).click();

	await expect(page.getByRole('heading', { name: 'Konzertreise nach China' })).toBeVisible();
	await expect(page.locator('.when')).toHaveText(/^\s*2001\s*Konzertfahrt\s*$/);
	await open(page, '/fahrten');
	await expect(page.getByRole('link', { name: /Konzertreise nach China/ })).toContainText(/2001\s*Peking/);
});

test('a member signs up for a trip, changes it and calls off again (#334)', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/fahrten');
	await page.getByRole('link', { name: /Probenwochenende Haltern/ }).click();
	await expect(page.getByRole('heading', { name: 'Fährst du mit?' })).toBeVisible();
	await page.getByLabel(/Hinweis an die Organisation/).fill('Komme gern');
	await page.getByRole('button', { name: 'Ich fahre mit' }).click();
	await expect(page.getByText('Du bist angemeldet.')).toBeVisible();
	// Only now there's a plan to open, lists to fill in, and the others to see.
	await expect(page.getByRole('link', { name: /Plan der Tage/ })).toBeVisible();
	await expect(page.getByRole('link', { name: /Deine Listen/ })).toContainText('0 von 6 ausgefüllt');
	await expect(page.getByRole('listitem').filter({ hasText: 'Mia Beispiel' })).toBeVisible();
	await expectAccessible(page);

	await page.getByText('Anmeldung ändern').click();
	await expect(page.getByLabel(/Hinweis an die Organisation/)).toHaveValue('Komme gern');
	await page.getByRole('button', { name: 'Absagen' }).click();
	await expect(page.getByRole('link', { name: /Deine Listen/ })).toHaveCount(0);
	await expect(page.locator('#answer-title')).not.toHaveText('Du bist angemeldet.');
});

test('a scan wish lands on the scanning team\'s board', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	// A piece the archive doesn't have: from the empty search.
	await open(page, '/stuecke?suche=Bolero');
	await page.getByRole('link', { name: 'Scan wünschen' }).click();
	await expect(page.getByLabel('Welches Stück?')).toHaveValue('Bolero');
	await expect(page.getByText('Nicht im Archiv: Du wünschst dir das ganze Stück.')).toBeVisible();
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Scan wünschen' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Danke!' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Deine Wünsche' })).toContainText('Bolero');

	// A part of one it has: typing its title offers the piece.
	await page.getByLabel('Welches Stück?').fill('nachtmusik');
	await page.getByRole('link', { name: /Nachtmusik/ }).first().click();
	await page.getByLabel('Welche Stimme fehlt?').selectOption('Oboe');
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Scan wünschen' }).click();
	await expect(page.getByRole('region', { name: 'Deine Wünsche' })).toContainText('Oboe');
});

test('scan wishes on the board: planned, declined with a reason', async ({ page }) => {
	await open(page, '/scan-wunsch?titel=Bolero');
	await page.getByRole('button', { name: 'Scan wünschen' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Danke!' })).toBeVisible();
	await open(page, '/meldungen?ansicht=scannen');
	const board = page.getByRole('region', { name: /^Zum Scannen/ });
	await expect(board).toContainText('Bolero');
	await expect(board).toContainText('Stück fehlt');
	await expect(board).toContainText('Gewünscht von');
	await expectAccessible(page);
	await board.getByText('Auftrag ändern').click();
	await board.getByLabel('Warum es nicht geht', { exact: false }).fill('Haben wir nicht');
	await board.getByRole('button', { name: 'Geht nicht' }).click();
	await expect(board).not.toContainText('Bolero');
	await open(page, '/scan-wunsch');
	await expect(page.getByRole('region', { name: 'Deine Wünsche' })).toContainText('Haben wir nicht');
});

test('from an empty chair to a ready message for someone who could step in (#616)', async ({ page }) => {
	await resetDemo(page);
	await open(page, '/kalender/demo-herbstkonzert/bestuhlung');
	await page.getByRole('button', { name: 'Wer könnte einspringen? (Kontrabass)' }).click();
	const dialog = page.getByRole('dialog', { name: 'Wer könnte einspringen: Kontrabass' });
	await dialog.getByRole('button', { name: /Bea Bass/ }).click();
	await expect(dialog.getByText('Hallo Bea, für „Herbstkonzert“ fehlt uns noch Kontrabass.')).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Teilen' })).toBeVisible();
	await expectAccessible(page);

	// From the concert's own page, an uncovered part leads straight there.
	await open(page, '/kalender/demo-herbstkonzert/bestuhlung?stimme=Cello');
	await expect(page.getByRole('dialog', { name: 'Wer könnte einspringen: Cello' }).getByRole('button', { name: /Paul Probe/ })).toBeVisible();
});

test('who plays which voice of a flexible arrangement, changed for one orchestra', async ({ page }) => {
	await open(page, '/einstellungen');
	const table = page.locator('details').filter({ hasText: 'Wer spielt welche Stimme' });
	await table.locator('summary').click();
	await table.getByRole('radio', { name: 'EO', exact: true }).click();
	const violin = table.getByLabel('Stimmen der Reihe nach: Geige 2');
	await expect(violin).toHaveValue('');
	await violin.fill('drei');
	await table.getByRole('button', { name: 'Stimmen speichern' }).click();
	await expect(table.getByRole('alert')).toContainText('Geige 2');
	await violin.fill('3');
	await table.getByRole('button', { name: 'Stimmen speichern' }).click();
	await expect(table.getByRole('status')).toHaveText('Gespeichert. Gilt sofort.');
	await expect(violin).toHaveValue('3');
	await expectAccessible(page);
	// The other orchestras keep theirs.
	await table.getByRole('radio', { name: 'A', exact: true }).click();
	await expect(table.getByLabel('Stimmen der Reihe nach: Geige 2')).toHaveValue('');
	// The demo member plays Geige II in the EO.
	await switchRole(page, 'mitglied');
	await open(page, '/stuecke/demo-tedeum');
	await expect(page.getByRole('link', { name: 'Deine Stimme: Stimme 3 in C' })).toBeVisible();
});
