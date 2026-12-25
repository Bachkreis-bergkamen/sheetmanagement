<script lang="ts">
	import { enhance } from '$app/forms';
	import { askFirst, FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { ShownFavourites } from '#lib/server/favourites.ts';
	import Icon from '../Icon.svelte';
	import Section from './Section.svelte';
	import type { FormResult } from './types.ts';

	/** After a concert: which piece the audience liked best, and what they wrote (#668). */
	let { favourites, result }: { favourites: ShownFavourites; result: FormResult } = $props();
	const tx = t.favourites;
	const saving = new FormState();
</script>

<Section title={tx.title} id="lieblingsstueck">
	<div class="ui-card">
		{#if favourites.votes}
			<p class="lead">{tx.lead(favourites.votes)}</p>
			<ol>
				{#each favourites.results as piece, index (piece.title)}
					<li class:first={index === 0}>
						<span class="title">{#if index === 0}<Icon name="heart" size={16} />{/if}{piece.title}</span>
						<span class="n">{tx.votes(piece.votes)}</span>
						<span class="bar" aria-hidden="true"><span style:width="{piece.percent}%"></span></span>
					</li>
				{/each}
			</ol>
		{/if}
		{#if favourites.greetings.length}
			<h3>{tx.greetings}</h3>
			{#each favourites.greetings as greeting (greeting.id)}
				<figure class:waiting={!greeting.shown}>
					<blockquote>{greeting.text}</blockquote>
					{#if favourites.edits}
						{#if !greeting.shown}<p class="ui-hint">{tx.waiting}</p>{/if}
						<div class="actions">
							{#if !greeting.shown}
								<form method="POST" action="?/greeting" use:enhance={saving.submit()}>
									<input type="hidden" name="id" value={greeting.id} />
									<button class="btn small" name="zeigen" value="1" disabled={saving.busy}><Icon name="check" size={14} />{tx.show}</button>
								</form>
							{/if}
							<form method="POST" action="?/greeting" use:enhance={saving.submit()} onsubmit={askFirst(tx.confirmRemove)}>
								<input type="hidden" name="id" value={greeting.id} />
								<button class="btn ghost small" disabled={saving.busy}><Icon name="trash" size={14} />{tx.remove}</button>
							</form>
						</div>
					{/if}
				</figure>
			{/each}
		{/if}
		{#if result?.greetingError}<p class="msg error" role="alert">{result.greetingError}</p>{/if}
	</div>
</Section>

<style>
	.ui-card {
		display: grid;
		gap: var(--space-3);
	}

	p,
	ol,
	figure,
	blockquote,
	h3 {
		margin: 0;
	}

	.lead {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	ol {
		display: grid;
		gap: var(--space-3);
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-1) var(--space-3);
	}

	.title {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.first .title {
		font-weight: 600;
	}

	.title :global(svg) {
		margin-right: var(--space-1);
		color: var(--accent);
		vertical-align: -2px;
	}

	.n {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	.bar {
		grid-column: 1 / -1;
		height: 6px;
		border-radius: 3px;
		background: var(--surface-2);
	}

	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
	}

	h3 {
		margin-top: var(--space-2);
		font-size: var(--text-base);
	}

	figure {
		display: grid;
		gap: var(--space-2);
		padding-left: var(--space-3);
		border-left: 3px solid var(--accent);
	}

	figure.waiting {
		border-left-color: var(--border);
	}

	blockquote {
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
