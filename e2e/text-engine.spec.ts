import { expect, open, resetDemo, test } from './demo.ts';

/** Text recognition for scanned scores (#636): everything it loads comes from our own address. */
test('reads the names on a scan without asking any other host', async ({ page, baseURL }) => {
	await resetDemo(page);
	const elsewhere: string[] = [];
	page.context().on('request', (request) => {
		if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!)) elsewhere.push(request.url());
	});
	const response = await page.goto('/fehlende-stimmen');
	expect(response!.headers()).toMatchObject({ 'permissions-policy': 'camera=(self), geolocation=(), microphone=(self)', 'strict-transport-security': 'max-age=31536000' });
	expect(response!.headers()['content-security-policy']).toMatch(/form-action 'self'/);
	expect(response!.headers()['content-security-policy']).not.toMatch(/https?:|blob:/);
	await open(page, '/fehlende-stimmen');
	const text = await page.evaluate(async () => {
		// The demo is Vite's dev server, which hands out a module by its path.
		const module = '/src/lib/music/text-engine.ts';
		const { textEngine } = (await import(/* @vite-ignore */ module)) as typeof import('../src/lib/music/text-engine.ts');
		const canvas = document.createElement('canvas');
		canvas.width = 600;
		canvas.height = 200;
		const context = canvas.getContext('2d')!;
		context.fillStyle = 'white';
		context.fillRect(0, 0, 600, 200);
		context.fillStyle = 'black';
		context.font = '64px serif';
		context.fillText('Violoncello', 60, 120);
		const engine = await textEngine();
		const { data } = await engine.recognize(canvas);
		await engine.terminate();
		return data.text;
	});
	expect(text).toContain('Violoncello');
	expect(elsewhere).toEqual([]);
});
