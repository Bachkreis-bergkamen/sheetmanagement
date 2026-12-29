<script lang="ts">
	import { onDestroy } from 'svelte';
	import { showError } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { OFFER_MAX_BYTES, OFFER_MAX_PAGES, OFFERS_URL } from '#lib/offers/offers.ts';
	import { isPdfFile, pagesPdf } from '#lib/offers/pages-pdf.ts';
	import Icon from './Icon.svelte';
	import PageOrder from './PageOrder.svelte';

	/**
	 * "Hast du die Stimme selbst?" on /scan-wunsch: photos of the pages or a PDF, made into one PDF
	 * on the device and sent for someone to look at. Pages come in the order they are chosen,
	 * can be put in another, and can be added one by one, as with a phone in front of the music stand.
	 */
	interface Props {
		pieceId: string;
		instrument: string;
		number: string;
		/** The key of a flexible arrangement's voice ("C"); empty for any other part. */
		voiceKey?: string;
		comment: string;
		/** Pages are chosen. */
		active?: boolean;
		ondone: (part: string) => unknown;
	}
	let { pieceId, instrument, number, voiceKey = '', comment, active = $bindable(false), ondone }: Props = $props();

	const tx = t.offers;
	interface Page {
		file: File;
		/** A local address to show a photo; none for a PDF. */
		preview?: string;
	}
	let pages = $state.raw<Page[]>([]);
	const name = (page: Page, i: number) => (page.preview ? tx.page(i + 1) : page.file.name);
	let working = $state<'' | 'preparing' | 'sending'>('');

	function show(next: Page[]) {
		for (const page of pages) if (page.preview && !next.includes(page)) URL.revokeObjectURL(page.preview);
		pages = next;
		active = next.length > 0;
	}
	onDestroy(() => show([]));

	function choose(input: HTMLInputElement) {
		const files = [...(input.files ?? [])];
		input.value = '';
		const usable = files.filter((file) => isPdfFile(file) || file.type.startsWith('image/'));
		if (usable.length < files.length) showError(tx.problems.badFile);
		if (pages.length + usable.length > OFFER_MAX_PAGES) return showError(tx.problems.tooMany(OFFER_MAX_PAGES));
		show([...pages, ...usable.map((file) => ({ file, ...(isPdfFile(file) ? {} : { preview: URL.createObjectURL(file) }) }))]);
	}

	async function send() {
		if (!instrument) return showError(t.scanWish.partNeeded);
		working = 'preparing';
		try {
			const made = await pagesPdf(pages.map((page) => page.file)).catch((cause) => (console.error(cause), null));
			if (!made) return showError(tx.problems.badFile);
			if (made.pages > OFFER_MAX_PAGES) return showError(tx.problems.tooMany(OFFER_MAX_PAGES));
			if (made.pdf.size > OFFER_MAX_BYTES) return showError(tx.problems.tooLarge(OFFER_MAX_BYTES / 1024 / 1024));
			working = 'sending';
			const query = new URLSearchParams({ stueck: pieceId, instrument, nummer: number, ...(voiceKey ? { stimmung: voiceKey } : {}), hinweis: comment });
			const response = await fetch(`${OFFERS_URL}?${query}`, { method: 'POST', headers: { 'content-type': 'application/pdf', accept: 'application/json' }, body: made.pdf });
			const answer = (await response.json().catch(() => null)) as { part?: string; message?: string } | null;
			// A server error has no message of its own worth reading.
			if (!response.ok || !answer?.part) return showError((response.status < 500 || response.status === 507) && answer?.message ? answer.message : tx.problems.failed);
			show([]);
			await ondone(answer.part);
		} catch (cause) {
			console.error('Uploading a part failed:', cause);
			showError(tx.problems.failed);
		} finally {
			working = '';
		}
	}
</script>

<div class="upload">
	<h2>{tx.question}</h2>
	{#if !pages.length}<p class="ui-hint">{tx.lead}</p>{/if}
	{#if pages.length}
		<PageOrder {pages} label={tx.pages} {name} disabled={!!working} onorder={(next) => show(next)} remove={{ label: tx.removePage, take: (page) => show(pages.filter((other) => other !== page)) }}>
			{#snippet picture(page, i)}
				{#if page.preview}<img src={page.preview} alt={name(page, i)} draggable="false" />{:else}<span class="pdf"><Icon name="file" size={24} /><span>{page.file.name}</span></span>{/if}
			{/snippet}
		</PageOrder>
	{/if}
	<div class="actions">
		{#if pages.length}
			<button type="button" class="btn" disabled={!!working} onclick={send}><Icon name="up" size={16} />{tx.send}</button>
		{/if}
		<label class="btn pick" class:ghost={pages.length} class:off={!!working}>
			<Icon name={pages.length ? 'plus' : 'camera'} size={16} />{pages.length ? tx.more : tx.choose}
			<input type="file" accept="image/*,application/pdf,.pdf" multiple disabled={!!working} onchange={(event) => choose(event.currentTarget)} />
		</label>
		{#if working}<span class="ui-hint" role="status">{working === 'preparing' ? tx.preparing : tx.sending}</span>{/if}
	</div>
</div>

<style>
	.upload {
		display: grid;
		gap: var(--space-3);
	}

	h2 {
		margin: 0;
		font-size: var(--text-base);
		font-weight: 600;
	}

	p {
		margin: 0;
	}

	img,
	.pdf {
		display: grid;
		width: 100%;
		aspect-ratio: 3 / 4;
		background: var(--surface-2);
		object-fit: cover;
	}

	.pdf {
		place-content: center;
		justify-items: center;
		gap: var(--space-1);
		padding: var(--space-2);
		overflow: hidden;
		font-size: var(--text-2xs);
		text-align: center;
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}

	.pick {
		position: relative;
		cursor: pointer;
	}

	.pick.off {
		opacity: 0.5;
	}

	/* The button around it is what's seen; the field stays reachable by keyboard. */
	.pick input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}

	.pick:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
</style>
