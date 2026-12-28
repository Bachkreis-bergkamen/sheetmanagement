<script lang="ts">
	import { splitList } from '#lib/repertoire/lists.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { Piece } from './types.ts';

	/** What a medley is made of, in the banner: its songs in their order, a long list shortened until asked for. */
	let { piece }: { piece: Piece } = $props();

	const SHOWN = 6;
	let opened = $state<string | null>(null);
	// Never a button for a single song more.
	const short = $derived(opened !== piece.id && piece.contents.length > SHOWN + 1);
	const songs = $derived(short ? piece.contents.slice(0, SHOWN) : piece.contents);
	/** The composer over the title already says who wrote it. */
	const by = (composer: string | undefined) => (composer && composer !== piece.composer ? splitList(composer) : []);
</script>

<div class="songs">
	<h2 id="songs-title">{t.piece.contents}</h2>
	<ol aria-labelledby="songs-title">
		{#each songs as song, i (i)}
			<li>
				{song.title}
				{#if by(song.composer).length}
					<span class="by">{#each by(song.composer) as name, j (name)}{#if j}{', '}{/if}<a href="/stuecke?komponist={encodeURIComponent(name)}" title={t.piece.allBy(name)}>{name}</a>{/each}</span>
				{/if}
			</li>
		{/each}
	</ol>
	{#if short}<button type="button" onclick={() => (opened = piece.id)}>{t.piece.allSongs(piece.contents.length)}</button>{/if}
</div>

<style>
	.songs {
		max-width: 46rem;
		padding-top: var(--space-3);
		border-top: 1px solid color-mix(in oklab, currentColor 25%, transparent);
	}

	h2 {
		margin: 0 0 var(--space-1);
		color: inherit;
		font-family: inherit;
		font-size: var(--text-sm);
		font-weight: 650;
	}

	/* In reading order down each column, so the order of the music stays clear. */
	ol {
		columns: 15rem 2;
		column-gap: var(--space-6);
		margin: 0;
		padding: 0;
		list-style: none;
		counter-reset: song;
	}

	li {
		position: relative;
		padding: 3px 0 3px 1.75em;
		break-inside: avoid;
		overflow-wrap: anywhere;
		counter-increment: song;
	}

	li::before {
		content: counter(song);
		position: absolute;
		left: 0;
		font-variant-numeric: tabular-nums;
		opacity: 0.8;
	}

	.by {
		font-size: var(--text-sm);
		opacity: 0.88;
	}

	.by a {
		color: inherit;
		text-decoration: underline;
		text-decoration-color: color-mix(in oklab, currentColor 40%, transparent);
		text-underline-offset: 3px;
	}

	.by a:hover {
		text-decoration-color: currentColor;
	}

	button {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
