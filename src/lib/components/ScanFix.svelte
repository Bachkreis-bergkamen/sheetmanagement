<script lang="ts">
	import { onMount } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { fixPdf, planPages, suggestFix, wantsEvenMargins, type PagePlan } from '#lib/music/scan-fix.ts';
	import { contentBox, MAX_ANGLE, type Box, type Turn } from '#lib/music/scan-look.ts';
	import { scanPage, type ScannedPage } from '#lib/music/scan-reader.ts';
	import { openScore, type OpenScore } from '#lib/music/score-reader.ts';
	import Icon from './Icon.svelte';

	/**
	 * Straightens a scanned part (#455): every page measured in the browser, the suggestion shown
	 * as it will look, each page adjustable by hand. `onsave` gets the new PDF.
	 */
	let { file, onsave, onclose }: { file: { id: string; fileName: string }; onsave: (pdf: Blob) => void; onclose: () => void } = $props();

	const s = t.scanFix;
	let dialog: HTMLDialogElement;
	let score: OpenScore | undefined;
	let closed = false;

	/** The measured pages don't change; only what is to be done with them does. */
	let pages = $state.raw<ScannedPage[]>([]);
	let fixes = $state<{ turn: Turn; angle: number }[]>([]);
	let even = $state(false);
	let measuring = $state('');
	let saving = $state(false);
	let problem = $state('');

	const sizes = $derived(pages.map((page) => page.size));
	/** Where each page's music was found last: moving one page's slider doesn't look at all the others again. */
	const boxes = new WeakMap<ScannedPage, { key: string; box: Box | null }>();
	function boxOf(page: ScannedPage, turn: Turn, angle: number): Box | null {
		const key = `${turn} ${angle}`;
		let known = boxes.get(page);
		if (known?.key !== key) boxes.set(page, (known = { key, box: contentBox(page.ink, turn, angle) }));
		return known.box;
	}
	const boxed = $derived(fixes.map(({ turn, angle }, i) => ({ turn, angle, box: boxOf(pages[i], turn, angle) })));
	const plans = $derived(planPages(sizes, boxed, even));
	const changed = $derived(plans.filter((plan) => plan.changed).length);

	function suggest() {
		fixes = pages.map(({ look }) => suggestFix(look));
		even = wantsEvenMargins(sizes, boxed);
	}

	onMount(() => {
		dialog.showModal();
		measure();
		return () => {
			closed = true;
			score?.destroy();
		};
	});

	async function measure() {
		try {
			score = await openScore(file.id);
			const count = score.doc.numPages;
			const found: ScannedPage[] = [];
			for (let page = 1; page <= count && !closed; page++) {
				measuring = s.measuring(page, count);
				found.push(await scanPage(score, page));
			}
			if (closed) return;
			pages = found;
			suggest();
		} catch (error) {
			if (closed) return;
			console.error('Reading a scan failed:', error);
			problem = t.pieceFolder.board.cantRead(file.fileName);
		} finally {
			measuring = '';
		}
	}

	const quarter = (i: number, by: 90 | 270) => {
		fixes[i].turn = ((fixes[i].turn + by) % 360) as Turn;
	};

	/** The page as it will be. */
	function draw(canvas: HTMLCanvasElement, page: ScannedPage, plan: PagePlan) {
		const scale = page.picture.width / page.size.width;
		canvas.width = Math.round(plan.width * scale);
		canvas.height = Math.round(plan.height * scale);
		const context = canvas.getContext('2d')!;
		context.fillStyle = 'white';
		context.fillRect(0, 0, canvas.width, canvas.height);
		const [a, b, c, d, e, f] = plan.matrix;
		context.setTransform(a, b, c, d, e * scale, f * scale);
		context.drawImage(page.picture, 0, 0);
	}

	async function save() {
		if (!score || saving) return;
		saving = true;
		problem = '';
		try {
			const { PDFDocument } = await import('@cantoo/pdf-lib');
			// The very bytes that were measured. Copy-protected publisher PDFs open with the empty password.
			const source = await PDFDocument.load(await score.doc.getData(), { password: '' });
			const pdf = new Blob([(await fixPdf(source, $state.snapshot(plans) as PagePlan[])) as BlobPart], { type: 'application/pdf' });
			if (!closed) onsave(pdf);
		} catch (error) {
			console.error('Straightening failed:', error);
			problem = s.failed;
		} finally {
			saving = false;
		}
	}
</script>

<dialog bind:this={dialog} aria-labelledby="scan-fix-title" {onclose}>
	<h2 id="scan-fix-title">{s.title(file.fileName)}</h2>
	<p class="muted">{s.lead}</p>
	{#if problem}<p class="msg error" role="alert">{problem}</p>{/if}
	{#if pages.length}
		<p role="status">{changed ? s.suggested(changed) : pages.every((page) => !suggestFix(page.look).turn && !suggestFix(page.look).angle) ? s.allStraight : s.unchanged}</p>
		<ol class="pages">
			{#each pages as page, i (i)}
				<li class:changed={plans[i].changed}>
					<canvas {@attach (canvas) => draw(canvas, page, plans[i])} aria-hidden="true"></canvas>
					<span class="bar">
						<strong>{s.page(i + 1)}</strong>
						<button type="button" aria-label={s.turnLeft(i + 1)} title={s.turnLeft(i + 1)} disabled={saving} onclick={() => quarter(i, 270)}><span class="mirrored"><Icon name="refresh" size={14} /></span></button>
						<button type="button" aria-label={s.turnRight(i + 1)} title={s.turnRight(i + 1)} disabled={saving} onclick={() => quarter(i, 90)}><Icon name="refresh" size={14} /></button>
					</span>
					<span class="bar">
						<input type="range" min={-MAX_ANGLE} max={MAX_ANGLE} step="0.05" bind:value={fixes[i].angle} aria-label={s.angle(i + 1)} aria-valuetext={s.degrees(fixes[i].angle)} disabled={saving} />
						<output>{s.degrees(fixes[i].angle)}</output>
					</span>
					{#if !page.look.staves}<span class="muted none">{s.noStaves}</span>{/if}
				</li>
			{/each}
		</ol>
		<label class="check"><input type="checkbox" bind:checked={even} disabled={saving} />{s.even}</label>
		<p class="muted small">{s.keepsOld} {s.marksShift}</p>
	{:else if !problem}
		<p class="msg info" role="status">{measuring || t.pieceFolder.board.reading}</p>
	{/if}
	<div class="actions">
		<button class="btn primary" type="button" disabled={!changed || saving} onclick={save}>{saving ? s.saving : s.save}</button>
		<button class="btn" type="button" onclick={() => dialog.close()}>{s.cancel}</button>
		{#if pages.length}<button class="btn ghost" type="button" disabled={saving} onclick={suggest}>{s.reset}</button>{/if}
	</div>
</dialog>

<style>
	dialog {
		width: min(56rem, calc(100vw - 2rem));
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		padding: var(--space-4);
		color: inherit;
		background: var(--surface, Canvas);
	}
	dialog[open] {
		display: grid;
		gap: var(--space-3);
	}
	h2 {
		margin: 0;
		font-size: 1.1rem;
		overflow-wrap: anywhere;
	}
	p {
		margin: 0;
	}
	.pages {
		list-style: none;
		margin: 0;
		padding: 0.25rem;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
		gap: var(--space-3);
		max-height: 55vh;
		overflow-y: auto;
	}
	.pages li {
		display: grid;
		align-content: start;
		gap: 0.35rem;
		min-width: 0;
	}
	canvas {
		width: 100%;
		height: auto;
		border: 2px solid var(--hairline);
		background: white;
	}
	.changed canvas {
		border-color: var(--accent);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.bar strong {
		margin-right: auto;
	}
	.bar button {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
		color: inherit;
		cursor: pointer;
	}
	.mirrored {
		display: grid;
		transform: scaleX(-1);
	}
	.bar input {
		flex: 1;
		min-width: 0;
	}
	output {
		min-width: 3rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
		font-size: var(--text-xs);
	}
	.none,
	.small {
		font-size: var(--text-xs);
	}
	.check {
		display: flex;
		align-items: start;
		gap: 0.5rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
