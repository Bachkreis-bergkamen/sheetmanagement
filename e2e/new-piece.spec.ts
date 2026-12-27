import type { Page } from '@playwright/test';
import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** Wikidata and IMSLP, played by the test: a few works, answered as their interfaces answer. */
const item = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });
const text = (value: string) => ({ de: { value } });
const ENTITIES: Record<string, object> = {
	Q1: { labels: text('Finlandia'), descriptions: text('sinfonische Dichtung von Jean Sibelius'), claims: { P86: [item('Q9')] } },
	Q2: { labels: text('Finlandia-Hymne'), descriptions: text('Hymne von Jean Sibelius'), claims: { P86: [item('Q9')] } },
	Q3: { labels: text('Sleigh Ride'), descriptions: text('Komposition von Leroy Anderson'), claims: { P86: [item('Q8')], P571: [{ mainsnak: { datavalue: { value: { time: '+1948-01-01T00:00:00Z', precision: 9 } } } }] } },
	Q8: { labels: text('Leroy Anderson') },
	Q9: { labels: text('Jean Sibelius') }
};
async function playSources(page: Page) {
	await page.route('https://www.wikidata.org/**', (route) => {
		const params = new URL(route.request().url()).searchParams;
		const search = params.get('srsearch') ?? '';
		const found = /finlandia/i.test(search) ? ['Q1', 'Q2'] : /sleigh/i.test(search) ? ['Q3'] : [];
		const entities = Object.fromEntries((params.get('ids') ?? '').split('|').map((id) => [id, ENTITIES[id] ?? {}]));
		return route.fulfill({ json: params.get('list') === 'search' ? { query: { search: found.map((title) => ({ title })) } } : { entities } });
	});
	await page.route('**/api/werke?**', (route) => route.fulfill({ json: { catalogue: 'Op. 26', seconds: 480, style: 'Romantic' } }));
}

test.beforeEach(async ({ page }) => {
	await resetDemo(page);
	await playSources(page);
});

test('a new piece: its name is enough, the rest is suggested and checked', async ({ page }) => {
	await open(page, '/stuecke');
	await page.getByRole('link', { name: 'Neues Stück' }).click();
	await page.getByLabel('Welches Stück ist es?').fill('finlandia');
	const works = page.getByRole('list', { name: 'Welches Werk ist es?' });
	await expect(works.getByRole('button')).toHaveCount(3);
	await expectAccessible(page);
	await works.getByRole('button', { name: /sinfonische Dichtung/ }).click();

	await expect(page.getByRole('heading', { level: 2, name: 'Finlandia' })).toBeVisible();
	await expect(page.getByLabel('Komponist', { exact: true })).toHaveValue('Jean Sibelius');
	await expect(page.getByLabel('Werkverzeichnis')).toHaveValue('Op. 26');
	await expect(page.getByLabel('Genre')).toHaveValue('Romantik');
	// The recording that clearly fits is chosen, and its length goes with it.
	const recordings = page.getByRole('group', { name: 'Welche Aufnahme passt?' });
	await expect(recordings.getByRole('radio', { name: /Jean Sibelius: Finlandia/ })).toBeChecked();
	await expect(page.getByLabel('Dauer')).toHaveValue('3:45');
	// Without it, the original's length is offered, not filled in: an arrangement is often shorter.
	await recordings.getByRole('radio', { name: 'Keine davon' }).check();
	await expect(page.getByLabel('Dauer')).toHaveValue('');
	await page.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(page.getByLabel('Dauer')).toHaveValue('8:00');
	await recordings.getByRole('radio', { name: /Jean Sibelius: Finlandia/ }).check();
	await expect(page.getByLabel('Dauer')).toHaveValue('8:00');
	await page.getByLabel('Untertitel').fill('Tondichtung');
	await expectAccessible(page);
	await page.getByRole('button', { name: /^(Anlegen|Ohne Noten anlegen)$/ }).click();
	await expect(page).toHaveURL(/\/stuecke\/s-finlandia$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Finlandia' })).toBeVisible();

	await open(page, '/stuecke/s-finlandia/bearbeiten');
	await expect(page.locator('textarea[name=recording]')).toHaveValue(/watch\?v=aqz-KE-bpKQ 3:45$/);

	await open(page, '/stuecke?suche=tondichtung');
	await expect(page.getByRole('link', { name: /Finlandia/ })).toContainText('Tondichtung');
});

test('a new piece nobody knows is entered by hand, with the archive’s spelling of its composer (#638)', async ({ page }) => {
	await open(page, '/stuecke/neu?titel=Sleigh%20Ride');
	await expect(page.getByText('Vielleicht schon im Archiv:')).toBeVisible();
	await page.getByLabel('Welches Stück ist es?').fill('Bergkamen: Eine Suite');
	await expect(page.getByText('Zu diesem Namen wurde kein Werk gefunden.', { exact: false })).toBeVisible();
	await page.getByRole('button', { name: /selbst eintragen/ }).click();
	// A subtitle in the title is offered to stand on its own.
	await page.getByRole('button', { name: 'Aufteilen' }).click();
	await expect(page.getByLabel('Titel', { exact: true })).toHaveValue('Bergkamen');
	await expect(page.getByLabel('Untertitel')).toHaveValue('Eine Suite');
	const composer = page.getByLabel('Komponist', { exact: true });
	await composer.fill('Beethoven');
	await page.getByRole('button', { name: 'So schreiben' }).click();
	await expect(composer).toHaveValue('Ludwig van Beethoven');
	await expect(page.getByRole('button', { name: 'So schreiben' })).toHaveCount(0);
});

test('missing details are confirmed one piece at a time, and a step is undone', async ({ page }) => {
	await open(page, '/stuecke/angaben');
	await page.getByRole('link', { name: 'Vorschläge prüfen' }).click();
	const take = page.getByRole('button', { name: 'Übernehmen und weiter' });
	await expect(take).toBeVisible();
	await expectAccessible(page);
	const first = await page.getByRole('heading', { level: 2 }).textContent();
	await expect(page.getByRole('group', { name: 'Welche Aufnahme passt?' }).getByRole('radio').first()).toBeChecked();
	await take.click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 2 })).not.toHaveText(first!);
	await page.getByRole('button', { name: 'Rückgängig machen' }).click();
	await expect(page.getByText('Gespeichert.')).toHaveCount(0);

	// To the end, passing over the rest; skipped pieces can be brought back.
	const back = page.getByRole('button', { name: /übersprungene/ });
	const skip = page.getByRole('button', { name: 'Überspringen' });
	for (let i = 0; i < 20 && !(await back.isVisible()); i++) {
		await expect(skip.or(back).first()).toBeVisible();
		if (await skip.isVisible()) await skip.click();
	}
	await back.click();
	await expect(skip).toBeVisible();
});
