import { expect, expectAccessible, open, resetDemo, test } from './demo.ts';

/**
 * Practising with the Hörbeispiel (#614). YouTube isn't reached in the tests: this page stands in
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
