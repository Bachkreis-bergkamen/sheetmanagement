import { PDFDocument } from '@cantoo/pdf-lib';
import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/**
 * Practising with the Hörbeispiel (#614), and the bar that follows it through the part. YouTube isn't reached in the tests: this page stands in
 * for its player and answers the same messages, its clock running at the speed it was told.
 */
const PLAYER = `<!doctype html><title>Player</title><body style="background:#111"><script>
	let time = 0, rate = 1, state = 1, last = performance.now(), heard = false;
	const tell = (event, info) => parent.postMessage(JSON.stringify({ event, info, id: 1, channel: 'widget' }), '*');
	addEventListener('message', ({ data }) => {
		const message = JSON.parse(data);
		if (message.event === 'listening' && !heard) { heard = true; tell('initialDelivery', { currentTime: time, playbackRate: rate, playerState: state }); }
		if (message.event !== 'command') return;
		if (message.func === 'seekTo') time = message.args[0];
		if (message.func === 'setPlaybackRate') { rate = message.args[0]; tell('infoDelivery', { playbackRate: rate }); }
		if (message.func === 'playVideo') state = 1;
		document.body.dataset.sent = (document.body.dataset.sent || '') + message.func + ' ' + message.args.join(',') + ';';
	});
	setInterval(() => {
		const now = performance.now();
		if (state === 1) time += ((now - last) / 1000) * rate;
		last = now;
		if (heard) tell('infoDelivery', { currentTime: time });
	}, 100);
</script>`;

test('a member slows the recording down and loops a passage while the part stays open', async ({ page }) => {
	const asked: string[] = [];
	await page.route('https://www.youtube-nocookie.com/**', (route) => {
		asked.push(route.request().url());
		return route.fulfill({ contentType: 'text/html', body: PLAYER });
	});
	await resetDemo(page, 'mitglied');
	await open(page, '/ueben/demo-sleigh-7');
	await page.getByRole('button', { name: 'Hörbeispiel', exact: true }).click();
	const play = page.getByRole('button', { name: /^Abspielen/ });
	await expect(play).toBeVisible();
	expect(asked).toEqual([]);

	await play.click();
	const controls = page.getByRole('group', { name: 'Langsamer und in Schleife üben' });
	await controls.getByRole('radio', { name: '75 %' }).click();
	const sent = page.frameLocator('iframe').locator('body');
	await expect(sent).toHaveAttribute('data-sent', /setPlaybackRate 0\.75;/);

	// The end can only be set once there is something to repeat.
	await controls.getByRole('button', { name: 'Anfang hier' }).click();
	await expect(controls.getByRole('button', { name: 'Ende hier' })).toBeDisabled();
	await controls.getByRole('button', { name: 'Ende hier' }).click();
	await expect(controls.getByRole('status')).toContainText('Wiederholt sich');
	// Back to the start when set, and again each time the end is reached.
	await expect(sent).toHaveAttribute('data-sent', /(seekTo [\d.]+,true;.*){3}/);
	await expect(page.locator('canvas').first()).toBeVisible();

	await controls.getByRole('button', { name: 'Merken' }).click();
	await controls.getByRole('textbox', { name: 'Name der Stelle' }).fill('Buchstabe B');
	await controls.getByRole('button', { name: 'Speichern' }).click();
	await expect(controls.getByRole('status')).toHaveText('Wiederholt sich: Buchstabe B');
	await expectAccessible(page);

	// Still there after a reload; one tap plays it.
	await open(page, '/ueben/demo-sleigh-7');
	await page.getByRole('button', { name: 'Hörbeispiel', exact: true }).click();
	await play.click();
	await controls.getByRole('button', { name: 'Buchstabe B' }).click();
	await expect(sent).toHaveAttribute('data-sent', /seekTo [\d.]+,true;playVideo/);
	await controls.getByRole('button', { name: 'Buchstabe B löschen' }).click();
	await expect(controls.getByRole('button', { name: 'Buchstabe B' })).toHaveCount(0);
});

/** Two pages of three staves each, as a part prints them. */
async function twoPages() {
	const doc = await PDFDocument.create();
	for (let number = 0; number < 2; number++) {
		const page = doc.addPage([595, 842]);
		for (let staff = 0; staff < 3; staff++)
			for (let line = 0; line < 5; line++) {
				const y = 700 - staff * 200 - line * 7;
				page.drawLine({ start: { x: 56, y }, end: { x: 539, y }, thickness: 0.6 });
			}
	}
	return Buffer.from(await doc.save());
}

test('one member taps the lines along; then a bar runs through the music for the others and turns the page', async ({ page }) => {
	const pdf = await twoPages();
	await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: PLAYER }));
	await page.route('**/api/noten/**', (route) => route.fulfill({ contentType: 'application/pdf', body: pdf }));
	await resetDemo(page, 'mitglied');
	// One page at a time on the desktop too, so there is one to turn.
	await page.addInitScript(() => localStorage.setItem('practice-view', '"page"'));
	const listen = async () => {
		await open(page, '/ueben/demo-sleigh-7');
		await page.getByRole('button', { name: 'Hörbeispiel', exact: true }).click();
		await page.getByRole('button', { name: /^Abspielen/ }).click();
	};
	await listen();
	await page.getByRole('button', { name: 'Zeilen mittippen' }).click();
	const bar = page.getByRole('region', { name: 'Mitlaufender Balken' });
	const next = bar.getByRole('button', { name: 'Nächste Zeile' });
	const lines = (count: string) => expect(bar.getByRole('status')).toHaveText(count);

	// The first by touching it in the music, the others by the button, over to the second page.
	await expect(next).toBeEnabled();
	const sheet = (await page.locator('.sheet').boundingBox())!;
	await page.mouse.click(sheet.x + sheet.width / 2, sheet.y + (sheet.height * 156) / 842);
	await lines('1 Zeile');
	await expectAccessible(page);
	for (const count of ['2 Zeilen', '3 Zeilen', '4 Zeilen']) {
		// Two taps close together count as one, corrected: let the player's clock run on.
		const heard = await page.frameLocator('iframe').locator('body').evaluate(() => performance.now());
		await expect.poll(() => page.frameLocator('iframe').locator('body').evaluate(() => performance.now())).toBeGreaterThan(heard + 900);
		await next.click();
		await lines(count);
	}
	await expect(page.getByText('Seite 2 von 2')).toBeVisible();
	const saved = page.waitForResponse((response) => response.url().endsWith('/api/ueben/balken'));
	await bar.getByRole('button', { name: 'Stück zu Ende' }).click();
	expect((await saved).status()).toBe(204);
	await expect(bar).toHaveCount(0);

	// Opened anew, as anyone who plays the part: the bar moves, and the page turns with the music.
	// The accessibility check asked for less motion, which leaves the bar out.
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
	await listen();
	await expect(page.getByText('Seite 1 von 2')).toBeVisible();
	const now = page.locator('.follow-layer .now');
	await expect(now).toBeVisible();
	const before = await now.getAttribute('style');
	await expect.poll(() => now.getAttribute('style')).not.toBe(before);
	await expect(page.getByText('Seite 2 von 2')).toBeVisible();
	await expect(page.getByRole('checkbox', { name: 'Balken in den Noten mitlaufen lassen' })).toBeChecked();
});
