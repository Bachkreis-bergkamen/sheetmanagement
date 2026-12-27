import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/** The demo's concert is always weeks away: ?konzerttag shows the start page as on its day. */
test('on the day of a concert the start page leads through it', async ({ page }) => {
	// Two in the afternoon in Bergkamen: the demo member sets up chairs at three.
	const today = new Date();
	today.setUTCHours(12, 0, 0, 0);
	const summer = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }).format(today) === '14';
	await page.clock.setFixedTime(new Date(today.getTime() + (summer ? 0 : 3_600_000)));
	await resetDemo(page, 'mitglied');
	await open(page, '/?konzerttag');

	await expect(page.getByRole('heading', { name: 'Herbstkonzert' })).toBeVisible();
	await expect(page.getByText('Bis Aufbau: Stühle und Pulte')).toBeVisible();
	await expect(page.getByText('1 Std.', { exact: true })).toBeVisible();
	const stations = page.getByRole('list', { name: 'Ablauf' });
	await expect(stations.getByRole('listitem')).toHaveCount(4);
	await expect(stations).toContainText('Bühneneingang, Hofseite');
	await expectAccessible(page);

	// What is packed is remembered on the device.
	const pack = page.getByRole('group', { name: 'Eingepackt?' });
	for (const item of await pack.getByRole('checkbox').all()) await item.check();
	await expect(pack).toContainText('Alles dabei.');
	await open(page, '/?konzerttag');
	await expect(pack.getByRole('checkbox', { name: 'Deine Noten' })).toBeChecked();
});

test('on every other day the next date leads as before', async ({ page }) => {
	await resetDemo(page, 'mitglied');
	await open(page, '/');
	await expect(page.getByText(/^Bist du am .* dabei\?$/)).toBeVisible();
	await expect(page.getByText('Heute ist Konzert')).toHaveCount(0);
});
