<script lang="ts">
	import { onMount } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { planPages, wantsEvenMargins, type PagePlan } from '#lib/music/scan-fix.ts';
	import { openCleaner } from '#lib/music/scan-cleaner.ts';
	import { drawPlan, scanFile, type ScannedFile } from '#lib/music/scan-reader.ts';
	import ScanFix from './ScanFix.svelte';

	/**
	 * Straightens and cleans a whole piece (#455): looks through all its PDFs one after the other and
	 * lists those with crooked, turned or dirty pages as they will look, to tick, adjust and save together.
	 * `onlooked` hears of every file's crooked pages, `onsave` gets the ticked files with their plans.
	 */
	interface ScanRef {
		id: string;
		fileName: string;
	}
	let {
		files,
		onlooked,
		onsave,
		onclose
	}: {
		files: ScanRef[];
		onlooked: (fileId: string, wrong: number[]) => void;
		onsave: (files: (ScanRef & { plans: PagePlan[] })[]) => void;
		onclose: () => void;
	} = $props();

	const s = t.scanFix;
	let dialog: HTMLDialogElement;
	let closed = false;

	interface Found extends ScannedFile {
		file: ScanRef;
		even: boolean;
		chosen: boolean;
	}
	/** Replaced, not changed: the pictures in it are nothing to watch. */
	let found = $state.raw<Found[]>([]);
	let unread = $state<string[]>([]);
	let looked = $state(0);
	let total = $state(0);
	let adjusting = $state<Found | null>(null);

	const rows = $derived(found.map((item) => ({ item, plans: planPages(item.sizes, item.fixes, item.even) })));
	const chosen = $derived(rows.filter(({ item, plans }) => item.chosen && plans.some((plan) => plan.changed)));
	const cleanable = $derived(found.filter((item) => item.cleans.some(Boolean)));
	const looking = $derived(looked < total);
	const change = (which: (item: Found) => boolean, to: Partial<Found>) => (found = found.map((item) => (which(item) ? { ...item, ...to } : item)));

	const cleanFiles = (on: boolean) => (found = found.map((item) => ({ ...item, fixes: item.fixes.map((fix, i) => ({ ...fix, clean: on ? item.cleans[i] : null })) })));

	onMount(() => {
		dialog.showModal();
		look();
		return () => {
			closed = true;
		};
	});

	async function look() {
		// The board may read its files again meanwhile; what was there at the start is looked through.
		const all = [...files];
		total = all.length;
		const cleaner = openCleaner();
		for (const file of all) {
			try {
				const scan = await scanFile(file.id, cleaner, () => closed);
				if (closed || !scan) break;
				onlooked(file.id, scan.wrong);
				if (scan.wrong.length || scan.dirty) found = [...found, { ...scan, file, even: wantsEvenMargins(scan.sizes, scan.fixes), chosen: true }];
			} catch (error) {
				if (closed) break;
				console.error('Reading a scan failed:', error);
				unread.push(file.fileName);
			}
			looked++;
		}
		cleaner.close();
	}
</script>

<dialog bind:this={dialog} aria-labelledby="scan-all-title" {onclose}>
	<h2 id="scan-all-title">{s.allButton}</h2>
	<p class="muted">{s.allLead}</p>
	{#if looking}
		<div class="looking">
			<p role="status">{s.checking(looked + 1, total)}</p>
			<progress max={total} value={looked} aria-label={s.checking(looked + 1, total)}></progress>
		</div>
	{:else if found.length}
		<p role="status">{s.checkedWrong(found.length, total)}</p>
	{:else if total > unread.length}
		<p class="msg ok" role="status">{s.checkedFine(total - unread.length)}</p>
	{/if}
	{#if unread.length}<p class="msg error" role="alert">{s.unreadable(unread.join(', '))}</p>{/if}

	{#if rows.length}
		<ul class="files">
			{#each rows as { item, plans } (item.file.id)}
				<li class:off={!item.chosen}>
					<div class="bar">
						<label class="check">
							<input type="checkbox" checked={item.chosen} onchange={(event) => change((one) => one.file.id === item.file.id, { chosen: event.currentTarget.checked })} />
							<span><strong>{item.file.fileName}</strong> <span class="muted small count">{s.suggested(plans.filter((plan) => plan.changed).length)}</span></span>
						</label>
						<button class="btn ghost" type="button" title={s.adjustTitle(item.file.fileName)} onclick={() => (adjusting = item)}>{s.adjust}</button>
					</div>
					<!-- Scrolls sideways, so the keyboard has to reach it. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<div class="pages" role="group" aria-label={s.pagesOf(item.file.fileName)} tabindex="0">
						{#each plans as plan, i (i)}
							<canvas aria-hidden="true" class:changed={plan.changed} {@attach (canvas) => drawPlan(canvas, (plan.clean && item.cleans[i]?.picture) || item.pictures[i], item.sizes[i], plan)}></canvas>
						{/each}
					</div>
				</li>
			{/each}
		</ul>
		{#if cleanable.length}
			<label class="check"><input type="checkbox" checked={cleanable.every((item) => item.fixes.some((fix) => fix.clean))} onchange={(event) => cleanFiles(event.currentTarget.checked)} />{s.cleanAll}</label>
		{/if}
		<label class="check"><input type="checkbox" checked={found.every((item) => item.even)} indeterminate={found.some((item) => item.even) && !found.every((item) => item.even)} onchange={(event) => change(() => true, { even: event.currentTarget.checked })} />{s.even}</label>
		<p class="muted small">{s.keepsOld} {s.marksShift}</p>
	{/if}
	<div class="actions">
		{#if looking || found.length}
			<button class="btn primary" type="button" disabled={looking || !chosen.length} onclick={() => onsave(chosen.map(({ item, plans }) => ({ ...item.file, plans })))}>{chosen.length ? s.saveAll(chosen.length) : s.save}</button>
		{/if}
		<button class="btn ghost" type="button" onclick={() => dialog.close()}>{looking || found.length ? s.cancel : s.close}</button>
	</div>
</dialog>

{#if adjusting}
	{@const { file, fixes, even } = adjusting}
	<ScanFix
		{file}
		start={{ fixes, even }}
		onapply={(choice) => {
			change((one) => one.file.id === file.id, { ...choice, chosen: true });
			adjusting = null;
		}}
		onclose={() => (adjusting = null)}
	/>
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
		font-size: var(--text-lg);
	}
	p {
		margin: 0;
	}
	.looking {
		display: grid;
		gap: var(--space-2);
	}
	progress {
		width: 100%;
		accent-color: var(--accent);
	}
	.files {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
		max-height: 55vh;
		overflow-y: auto;
	}
	.files li {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.check {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		overflow-wrap: anywhere;
	}
	/* A long score scrolls sideways instead of pushing the other parts away. */
	.pages {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		overflow-x: auto;
		transition: opacity var(--fast) var(--ease);
	}
	.off .pages {
		opacity: 0.4;
	}
	canvas {
		flex: none;
		height: 8rem;
		border: 2px solid var(--hairline);
		border-radius: var(--radius-hair);
		background: white;
	}
	canvas.changed {
		border-color: var(--accent);
	}
	.small {
		font-size: var(--text-xs);
	}
	.count {
		display: block;
	}
	/* In reach on a phone too, where the dialog is longer than the screen. */
	.actions {
		position: sticky;
		bottom: calc(-1 * var(--space-4));
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0 calc(-1 * var(--space-4)) calc(-1 * var(--space-4));
		padding: var(--space-3) var(--space-4) var(--space-4);
		background: var(--surface);
	}
</style>
