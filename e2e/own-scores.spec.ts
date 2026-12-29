import { PDFDocument } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** A member's own scores: found on IMSLP or picked as a file, and kept on the device alone. */
test.beforeEach(async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await page.route('**/api/ueben/imslp?**', (route) =>
		route.fulfill({
			json: /dvo/i.test(new URL(route.request().url()).searchParams.get('suche') ?? '')
				? [
						{ title: 'Cello Concerto, Op.104', composer: 'Antonín Dvořák', url: 'https://imslp.org/wiki/Cello_Concerto%2C_Op.104_(Dvo%C5%99%C3%A1k%2C_Anton%C3%ADn)' },
						{ title: 'Cello Concerto in A major, B.10', composer: 'Antonín Dvořák', url: 'https://imslp.org/wiki/Cello_Concerto_in_A_major%2C_B.10_(Dvo%C5%99%C3%A1k%2C_Anton%C3%ADn)' }
					]
				: []
		})
	);
});

async function pdf(name: string, pages = 2) {
	const doc = await PDFDocument.create();
	for (let i = 0; i < pages; i++) doc.addPage([595, 842]).drawText(`Seite ${i + 1}`, { x: 60, y: 760, size: 24 });
	return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

/** Whether anything but the search and the practice time went to the server. */
function writes(page: Page) {
	const sent: string[] = [];
	page.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (request.method() !== 'GET' && !/^\/api\/(ueben\/runde|seitenaufruf|tempo|fehler)$/.test(path)) sent.push(`${request.method()} ${path}`);
	});
	return sent;
}

test('a concerto from IMSLP: found, added, marked, and never sent to the server', async ({ page }) => {
	await open(page, '/ueben');
	await page.getByRole('link', { name: /Eigene Noten/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Eigene Noten' })).toBeVisible();
	// From here on; the Übebereich itself syncs its progress.
	const sent = writes(page);

	await page.getByLabel('Stück und Komponist').fill('dvorak cellokonzert');
	await page.getByRole('search').getByRole('button', { name: 'Suchen' }).click();
	const works = page.getByRole('list', { name: 'Gefundene Werke' });
	await works.getByRole('button', { name: /Op\.104/ }).click();
	await expect(works.getByRole('link', { name: 'Seite auf IMSLP öffnen' })).toHaveAttribute('href', /^https:\/\/imslp\.org\/wiki\/Cello_Concerto/);
	await expectAccessible(page);

	// The file picked there gets the work's name.
	await works.getByLabel('Heruntergeladene Datei wählen').setInputFiles(await pdf('IMSLP123-PMLP9-cello.pdf', 1));
	await expect(page.getByLabel('Titel')).toHaveValue('Cello Concerto, Op.104');
	await expect(page.getByLabel('Komponist', { exact: true })).toHaveValue('Antonín Dvořák');
	await page.getByLabel('Stimme').fill('Cello');
	await page.getByRole('button', { name: 'Speichern' }).click();
	const score = page.getByRole('link', { name: /Cello Concerto, Op\.104.*Antonín Dvořák · Cello/ });
	await expect(score).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

	await score.click();
	await expect(page.getByText('Seite 1 von 1')).toBeVisible();
	await expect(page.locator('.slot canvas')).toHaveCount(1);
	await expectAccessible(page);
	// A symbol set with the pen stays on this device.
	await page.getByRole('button', { name: 'Stift', exact: true }).click();
	await page.getByRole('button', { name: 'Abstrich' }).click();
	await page.locator('svg.marks').click({ position: { x: 80, y: 80 } });
	await expect(page.getByText('Gespeichert', { exact: true })).toBeVisible();

	await page.reload();
	await expect(page.locator('.slot canvas')).toHaveCount(1);
	await expect(page.locator('svg.marks path').first()).toBeAttached();
	expect(sent).toEqual([]);
});

test('a PDF is named from its file, renamed and deleted; anything else is refused', async ({ page }) => {
	await open(page, '/ueben/eigene');
	const add = page.getByLabel('PDF oder Fotos hinzufügen');
	await add.setInputFiles({ name: 'seite.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<html>Bitte warten</html>') });
	await expect(page.getByText(/Das ist kein PDF/)).toBeVisible();

	// Two at once: named one after the other.
	await add.setInputFiles([await pdf('IMSLP01-PMLP02-Popper_-_Etude.pdf', 1), await pdf('Bach Suite.pdf', 1)]);
	await expect(page.getByLabel('Titel')).toHaveValue('Popper - Etude');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByLabel('Titel')).toHaveValue('Bach Suite');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText(/^2 Stücke, 0,1 MB auf diesem Gerät/)).toBeVisible();

	await page.getByRole('button', { name: '„Bach Suite“ bearbeiten' }).click();
	await page.getByLabel('Titel').fill('Suite Nr. 1');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('link', { name: 'Suite Nr. 1' })).toBeVisible();

	page.on('dialog', (dialog) => void dialog.accept());
	await page.getByRole('button', { name: '„Suite Nr. 1“ bearbeiten' }).click();
	await page.getByRole('button', { name: 'Vom Gerät löschen' }).click();
	await expect(page.getByRole('link', { name: 'Suite Nr. 1' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Popper - Etude' })).toBeVisible();
	await expectAccessible(page);

	// Another account on this device doesn't see them.
	await resetDemo(page, 'verwaltung');
	await open(page, '/ueben/eigene');
	await expect(page.getByRole('heading', { name: 'Auf IMSLP suchen' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Popper - Etude' })).toHaveCount(0);
});

/** What the device keeps of its only score: how wide each page is, which tells them apart, and the pages with marks. */
async function kept(page: Page) {
	const { file, marked } = await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve) => {
			const request = indexedDB.open('eigene-noten');
			request.onsuccess = () => resolve(request.result);
		});
		const all = <T>(request: IDBRequest<T>) => new Promise<T>((resolve) => (request.onsuccess = () => resolve(request.result)));
		const [files, marks] = await Promise.all([all(db.transaction('files').objectStore('files').getAll()), all(db.transaction('marks').objectStore('marks').getAllKeys())]);
		db.close();
		return { file: [...new Uint8Array(files[0])], marked: marks.map((key) => (key as [string, number])[1]) };
	});
	return { widths: (await PDFDocument.load(new Uint8Array(file))).getPages().map((each) => each.getWidth()), marked };
}

test('pages in the wrong order are sorted, when added and later, and marks move with them', async ({ page }) => {
	const doc = await PDFDocument.create();
	for (const width of [501, 502, 503]) doc.addPage([width, 700]).drawText(String(width), { x: 60, y: 600, size: 90 });
	await open(page, '/ueben/eigene');
	await page.getByLabel('PDF oder Fotos hinzufügen').setInputFiles({ name: 'Etüde.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) });
	await page.getByText('Seiten sortieren').click();
	const pages = page.getByRole('list', { name: 'Seiten in ihrer Reihenfolge' });
	await expect(pages.getByRole('listitem')).toHaveCount(3);
	// The last page first.
	await pages.getByRole('button', { name: 'Seite 3 verschieben' }).click();
	await expect(page.getByText('Seite 3 gewählt.', { exact: false })).toBeVisible();
	await expectAccessible(page);
	await pages.getByRole('button', { name: 'An Stelle 1 legen' }).click();
	await expect(page.getByText('Seite 3 ist jetzt Seite 1.')).toBeVisible();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('link', { name: 'Etüde' })).toBeVisible();
	expect(await kept(page)).toEqual({ widths: [503, 501, 502], marked: [] });

	await page.getByRole('link', { name: 'Etüde' }).click();
	await expect(page.locator('.slot canvas').first()).toBeVisible();
	await page.getByRole('button', { name: 'Stift', exact: true }).click();
	await page.getByRole('button', { name: 'Abstrich' }).click();
	await page.locator('svg.marks').first().click({ position: { x: 80, y: 80 } });
	await expect(page.getByText('Gespeichert', { exact: true })).toBeVisible();
	expect((await kept(page)).marked).toEqual([1]);

	// Later on, step by step; folding the pages keeps the order.
	await open(page, '/ueben/eigene');
	await page.getByRole('button', { name: '„Etüde“ bearbeiten' }).click();
	await page.getByText('Seiten sortieren').click();
	await pages.getByRole('button', { name: 'Seite 1 verschieben' }).click();
	const later = page.getByRole('button', { name: 'Weiter nach hinten' });
	await later.click();
	await later.click();
	await expect(later).toBeDisabled();
	await page.getByText('Seiten sortieren').click();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByLabel('Titel')).toHaveCount(0);
	expect(await kept(page)).toEqual({ widths: [501, 502, 503], marked: [3] });
});

test('photos of several pages show their order straight away', async ({ page }) => {
	const photo = (name: string) => ({
		name,
		mimeType: 'image/png',
		buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
	});
	await open(page, '/ueben/eigene');
	await page.getByLabel('PDF oder Fotos hinzufügen').setInputFiles([photo('eins.png'), photo('zwei.png')]);
	await expect(page.getByRole('list', { name: 'Seiten in ihrer Reihenfolge' }).getByRole('listitem')).toHaveCount(2);
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
