<script lang="ts">
	import { onMount } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { planPages, suggestFix, turnBox, wantsEvenMargins, type PageFix } from '#lib/music/scan-fix.ts';
	import { openCleaner, type Cleaner } from '#lib/music/scan-cleaner.ts';
	import { contentBox, inkWithin, MAX_HAND_ANGLE, type Box, type Turn } from '#lib/music/scan-look.ts';
	import { drawPlan, scanPage, straightPdf, type ScannedPage } from '#lib/music/scan-reader.ts';
	import { openScore, type OpenScore } from '#lib/music/score-reader.ts';
	import Icon from './Icon.svelte';
	import ScanCompare from './ScanCompare.svelte';
	import ScanCrop from './ScanCrop.svelte';

	/**
	 * Straightens and cleans a scanned part (#455): every page measured in the browser, the suggestion shown
	 * as it will look, each page adjustable by hand. `onsave` gets the new PDF. Opened from the
	 * whole piece's dialog, it begins with what was chosen there (`start`) and hands the choice
	 * back (`onapply`) instead of saving.
	 */
	let {
		file,
		start,
		onsave,
		onapply,
		onclose
	}: {
		file: { id: string; fileName: string };
		start?: { fixes: PageFix[]; even: boolean };
		onsave?: (pdf: Blob) => void;
		onapply?: (choice: { fixes: PageFix[]; even: boolean }) => void;
		onclose: () => void;
	} = $props();

	const s = t.scanFix;
	let dialog: HTMLDialogElement;
	let score = $state.raw<OpenScore>();
	let cleaner: Cleaner | undefined;
	let closed = false;

	/** The measured pages don't change; only what is to be done with them does. */
	let pages = $state.raw<ScannedPage[]>([]);
	let fixes = $state<{ turn: Turn; angle: number; clean: boolean; crop: Box | null }[]>([]);
	let even = $state(false);
	let measuring = $state('');
	let saving = $state(false);
	let problem = $state('');
	/** The page being looked at closely. */
	let comparing = $state<number | null>(null);
	/** The page being cut by hand. */
	let cropping = $state<number | null>(null);

	const sizes = $derived(pages.map((page) => page.size));
	/** Where each page's music was found last: moving one page's slider doesn't look at all the others again. */
	const boxes = new WeakMap<ScannedPage, { key: string; box: Box | null }>();
	function boxOf(page: ScannedPage, { turn, angle, crop }: { turn: Turn; angle: number; crop: Box | null }): Box | null {
		const key = JSON.stringify([turn, angle, crop]);
		let known = boxes.get(page);
		if (known?.key !== key) boxes.set(page, (known = { key, box: contentBox(crop ? inkWithin(page.ink, turn, angle, crop) : page.ink, turn, angle) }));
		return known.box;
	}
	const boxed = $derived(fixes.map(({ turn, angle, clean, crop }, i) => ({ turn, angle, crop, box: boxOf(pages[i], { turn, angle, crop }), clean: clean ? pages[i].clean : null })));
	const plans = $derived(planPages(sizes, boxed, even));
	const changed = $derived(plans.filter((plan) => plan.changed).length);

	const cleanable = $derived(pages.flatMap((page, i) => (page.clean ? [i] : [])));

	function suggest() {
		const dirty = pages.some((page) => page.clean?.dirty);
		fixes = pages.map(({ look, clean }) => ({ ...suggestFix(look), clean: dirty && !!clean, crop: null }));
		even = wantsEvenMargins(sizes, boxed);
	}

	onMount(() => {
		dialog.showModal();
		measure();
		return () => {
			closed = true;
			score?.destroy();
			cleaner?.close();
		};
	});

	async function measure() {
		try {
			score = await openScore(file.id);
			const cleaning = (cleaner = openCleaner());
			const count = score.doc.numPages;
			const found: ScannedPage[] = [];
			for (let page = 1; page <= count && !closed; page++) {
				measuring = s.measuring(page, count);
				found.push(await scanPage(score, page, cleaning));
			}
			if (closed) return;
			pages = found;
			if (start?.fixes.length === found.length) {
				fixes = start.fixes.map(({ turn, angle, clean, crop }, i) => ({ turn, angle, clean: !!clean && !!found[i].clean, crop: crop ?? null }));
				even = start.even;
			} else suggest();
		} catch (error) {
			if (closed) return;
			console.error('Reading a scan failed:', error);
			problem = t.pieceFolder.board.cantRead(file.fileName);
		} finally {
			measuring = '';
			// Its memory is as large as the pages it cleaned.
			cleaner?.close();
		}
	}

	const quarter = (i: number, by: 90 | 270) => {
		fixes[i].turn = ((fixes[i].turn + by) % 360) as Turn;
		const { crop } = fixes[i];
		if (crop) fixes[i].crop = turnBox(crop, by);
	};

	async function save() {
		if (!score || saving) return;
		if (onapply) return onapply({ fixes: boxed, even });
		saving = true;
		problem = '';
		try {
			const pdf = await straightPdf(file.id, plans, await score.doc.getData());
			if (!closed) onsave?.(pdf);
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
		<p role="status">{changed ? s.suggested(changed) : pages.every((page) => !suggestFix(page.look).turn && !suggestFix(page.look).angle && !page.clean?.dirty) ? s.allStraight : s.unchanged}</p>
		<ol class="pages">
			{#each pages as page, i (i)}
				<li class:changed={plans[i].changed}>
					<button class="picture" type="button" aria-label={s.lookAt(i + 1)} title={s.lookAt(i + 1)} onclick={() => (comparing = i)}>
						<canvas {@attach (canvas) => drawPlan(canvas, fixes[i].clean && page.clean ? page.clean.picture : page.picture, page.size, plans[i])} aria-hidden="true"></canvas>
					</button>
					<span class="bar">
						<strong>{s.page(i + 1)}</strong>
						<button type="button" aria-label={s.turnLeft(i + 1)} title={s.turnLeft(i + 1)} disabled={saving} onclick={() => quarter(i, 270)}><span class="mirrored"><Icon name="refresh" size={14} /></span></button>
						<button type="button" aria-label={s.turnRight(i + 1)} title={s.turnRight(i + 1)} disabled={saving} onclick={() => quarter(i, 90)}><Icon name="refresh" size={14} /></button>
					</span>
					<span class="bar">
						<input type="range" min={-MAX_HAND_ANGLE} max={MAX_HAND_ANGLE} step="0.05" bind:value={fixes[i].angle} aria-label={s.angle(i + 1)} aria-valuetext={s.degrees(fixes[i].angle)} disabled={saving} />
						<output>{s.degrees(fixes[i].angle)}</output>
					</span>
					<button class="btn ghost small" type="button" aria-label={s.cropPage(i + 1)} disabled={saving} onclick={() => (cropping = i)}><Icon name="crop" size={14} />{fixes[i].crop ? s.cropAgain : s.crop}</button>
					{#if page.clean}<label class="check small"><input type="checkbox" bind:checked={fixes[i].clean} aria-label={s.cleanPage(i + 1)} disabled={saving} />{s.clean}</label>{/if}
					{#if !page.look.staves}<span class="muted none">{s.noStaves}</span>{/if}
				</li>
			{/each}
		</ol>
		{#if cleanable.length > 1}
			<label class="check"><input type="checkbox" checked={cleanable.every((i) => fixes[i].clean)} onchange={(event) => cleanable.forEach((i) => (fixes[i].clean = event.currentTarget.checked))} disabled={saving} />{s.cleanAll}</label>
		{/if}
		<label class="check"><input type="checkbox" bind:checked={even} disabled={saving} />{s.even}</label>
		<p class="muted small">{s.keepsOld} {s.marksShift}</p>
	{:else if !problem}
		<p class="msg info" role="status">{measuring || t.pieceFolder.board.reading}</p>
	{/if}
	<div class="actions">
		<button class="btn primary" type="button" disabled={!changed || saving} onclick={save}>{saving ? s.saving : onapply ? s.apply : s.save}</button>
		<button class="btn ghost" type="button" onclick={() => dialog.close()}>{s.cancel}</button>
		{#if pages.length}<button class="btn ghost" type="button" disabled={saving} onclick={suggest}>{s.reset}</button>{/if}
	</div>
</dialog>

{#if cropping !== null && score}
	{@const i = cropping}
	<ScanCrop
		{score}
		number={i + 1}
		page={pages[i]}
		start={fixes[i]}
		onapply={(choice) => {
			fixes[i] = { ...fixes[i], ...choice };
			cropping = null;
		}}
		onclose={() => (cropping = null)}
	/>
{/if}

{#if comparing !== null && score}
	{@const page = pages[comparing]}
	<ScanCompare {score} number={comparing + 1} size={page.size} plan={plans[comparing]} onclose={() => (comparing = null)} />
{/if}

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
	.picture {
		padding: 0;
		border: 0;
		background: none;
		cursor: zoom-in;
	}
	.picture canvas {
		display: block;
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
