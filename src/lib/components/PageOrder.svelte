<script lang="ts" generics="T extends object">
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import * as t from '#lib/i18n/texts.ts';
	import { moved } from '#lib/pages/move.ts';
	import Icon from './Icon.svelte';

	/**
	 * Pages as small pictures, to put them in order: tap one, then the place it should go to. That
	 * needs no dragging, which is hard on a phone and impossible by keyboard; a mouse can drag as well.
	 */
	interface Props {
		pages: T[];
		/** What the list is called. */
		label: string;
		/** What a page is called, e.g. "Seite 2". */
		name: (page: T, index: number) => string;
		picture: Snippet<[T, number]>;
		disabled?: boolean;
		onorder: (pages: T[]) => void;
		/** With it, each page has a button to take it out. */
		remove?: { label: (name: string) => string; take: (page: T) => void };
	}
	let { pages, label, name, picture, disabled = false, onorder, remove }: Props = $props();

	const tx = t.pageOrder;
	let picked = $state.raw<T | null>(null);
	let said = $state('');
	// -1 also once the picked page was taken out.
	const at = $derived(picked ? pages.indexOf(picked) : -1);

	function put(from: number, to: number) {
		if (disabled || from < 0 || from === to) return;
		said = tx.moved(from + 1, to + 1);
		onorder(moved(pages, from, to));
	}

	function tap(page: T, index: number) {
		if (at < 0) {
			picked = page;
			said = '';
			return;
		}
		put(at, index);
		picked = null;
	}
</script>

<div class="order">
	{#if pages.length > 1}
		<div class="bar" class:on={at >= 0}>
			<p class="ui-hint" role="status">{at >= 0 ? (said ? `${said} ` : '') + tx.picked(at + 1) : said || tx.hint}</p>
			{#if at >= 0}
				<div class="buttons">
					<button type="button" class="btn secondary" aria-label={tx.earlier} title={tx.earlier} disabled={disabled || at === 0} onclick={() => put(at, at - 1)}><span class="left"><Icon name="arrow" size={18} /></span></button>
					<button type="button" class="btn secondary" aria-label={tx.later} title={tx.later} disabled={disabled || at === pages.length - 1} onclick={() => put(at, at + 1)}><Icon name="arrow" size={18} /></button>
					<button type="button" class="btn ghost" onclick={() => (picked = null)}>{tx.done}</button>
				</div>
			{/if}
		</div>
	{/if}
	<ol aria-label={label}>
		{#each pages as page, i (page)}
			{@const called = name(page, i)}
			<li
				animate:flip={{ duration: 180 }}
				draggable={!disabled && pages.length > 1}
				ondragstart={(event) => {
					picked = page;
					said = '';
					event.dataTransfer?.setData('text/plain', called);
				}}
				ondragover={(event) => at >= 0 && event.preventDefault()}
				ondrop={(event) => {
					event.preventDefault();
					put(at, i);
					picked = null;
				}}
				ondragend={() => (picked = null)}
			>
				<div class="page" class:picked={i === at}>
					{@render picture(page, i)}
					<span class="number" aria-hidden="true">{i + 1}</span>
				</div>
				<!-- Over the whole page, with a name that says what a tap does. -->
				<button
					type="button"
					class="tap"
					aria-pressed={i === at}
					aria-label={at >= 0 && i !== at ? tx.putHere(i + 1) : tx.move(called)}
					disabled={disabled || pages.length < 2}
					onclick={() => tap(page, i)}
				></button>
				{#if remove}
					<button type="button" class="remove" aria-label={remove.label(called)} title={remove.label(called)} {disabled} onclick={() => remove.take(page)}><Icon name="x" size={14} /></button>
				{/if}
			</li>
		{/each}
	</ol>
</div>

<style>
	.order {
		display: grid;
		gap: var(--space-2);
	}

	/* As high with the buttons as without, so the pages don't jump away from under the finger. */
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		min-height: 104px;
	}

	.bar p {
		flex: 1 1 16rem;
		margin: 0;
	}

	.bar.on p {
		color: var(--text);
		font-weight: 600;
	}

	.buttons {
		display: flex;
		gap: var(--space-2);
	}

	.left {
		display: grid;
		transform: scaleX(-1);
	}

	/* A long score scrolls in here, so what comes after it stays within reach. */
	ol {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
		gap: var(--space-3);
		max-height: 60vh;
		margin: 0 calc(-1 * var(--space-2));
		padding: var(--space-2);
		overflow-y: auto;
		list-style: none;
	}

	li {
		position: relative;
		max-width: 150px;
	}

	.page {
		display: grid;
		gap: var(--space-1);
		padding: 3px;
		border: 2px solid var(--border);
		border-radius: var(--radius-s);
		background: var(--surface);
	}

	.tap {
		position: absolute;
		inset: 0;
		border: 0;
		border-radius: var(--radius-s);
		background: none;
		cursor: pointer;
	}

	.tap:disabled {
		cursor: default;
	}

	.page.picked {
		border-color: var(--accent);
		background: var(--accent-soft);
	}

	.number {
		font-size: var(--text-sm);
		font-weight: 600;
		text-align: center;
	}

	.remove {
		position: absolute;
		top: calc(-1 * var(--space-2));
		right: calc(-1 * var(--space-2));
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--surface);
		color: var(--text);
		cursor: pointer;
	}

	@media (min-width: 720px) {
		.bar {
			min-height: var(--tap);
		}
	}
</style>
