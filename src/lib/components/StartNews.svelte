<script lang="ts" module>
	import type { IconName } from './Icon.svelte';

	/** One thing worth knowing, as a row: what it is, a line about it, and where a tap leads. */
	export interface NewsRow {
		key: string;
		href: string;
		icon: IconName;
		title: string;
		detail?: string;
		/** Offers a cross that puts it away for good, with this label. */
		dismiss?: { label: string; run: () => void };
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from './Icon.svelte';

	/**
	 * What there is besides the dates, on the start page: one list in one look, the first few rows
	 * at once and the rest on request. What comes first is the page's choice.
	 */
	let { rows }: { rows: NewsRow[] } = $props();

	const FIRST = 3;
	let all = $state(false);
	/** One more row takes no more room than the button would. */
	const shown = $derived(all || rows.length <= FIRST + 1 ? rows : rows.slice(0, FIRST));
	let list = $state<HTMLElement>();

	/** The button is gone once pressed: the keyboard goes on at the first row it brought. */
	async function showAll() {
		all = true;
		await tick();
		list?.querySelectorAll<HTMLElement>(':scope > li > a')[FIRST]?.focus();
	}
</script>

<section aria-labelledby="news-title">
	<h2 id="news-title">{t.home.news.title}</h2>
	<ul class="ui-list" bind:this={list}>
		{#each shown as row (row.key)}
			<li transition:slide={{ duration: 200 }}>
				<a href={row.href}>
					<span class="icon" aria-hidden="true"><Icon name={row.icon} size={18} /></span>
					<span class="text"><strong>{row.title}</strong>{#if row.detail}<small>{row.detail}</small>{/if}</span>
					{#if !row.dismiss}<span class="chevron"><Icon name="chevron" size={16} /></span>{/if}
				</a>
				{#if row.dismiss}
					<button class="dismiss" onclick={row.dismiss.run} aria-label={row.dismiss.label} title={row.dismiss.label}><Icon name="x" size={18} /></button>
				{/if}
			</li>
		{/each}
	</ul>
	{#if shown.length < rows.length}
		<button class="more" onclick={showAll}>{t.home.news.more(rows.length - shown.length)}</button>
	{/if}
</section>

<style>
	h2 {
		margin-bottom: var(--space-3);
		font-size: var(--text-lg);
		font-weight: 650;
	}

	li {
		display: flex;
		align-items: center;
	}

	a {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
		min-height: 60px;
		padding: var(--space-2) var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	a:hover {
		background: var(--surface-2);
	}

	.icon {
		display: grid;
		flex: none;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: var(--radius-control);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.text {
		display: grid;
		flex: 1;
		min-width: 0;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}

	strong {
		font-weight: 600;
	}

	small {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.chevron {
		display: grid;
		flex: none;
		color: var(--text-muted);
	}

	.dismiss {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		margin-right: var(--space-1);
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}

	.dismiss:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.more {
		min-height: var(--tap);
		padding: 0 var(--space-1);
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.more:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
