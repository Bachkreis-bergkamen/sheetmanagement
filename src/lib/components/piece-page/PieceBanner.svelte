<script lang="ts">
	import { arriving } from '#lib/arriving.svelte.ts';
	import { isMedley, shortComposers } from '#lib/repertoire/contents.ts';
	import { splitList } from '#lib/repertoire/lists.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import PieceCover from './PieceCover.svelte';
	import PieceSongs from './PieceSongs.svelte';
	import type { Piece, PieceData } from './types.ts';

	/** The banner in the orchestra's colour: the piece's cover with its name beside it. */
	let {
		piece,
		banner,
		canEdit
	}: {
		piece: Piece;
		banner: PieceData['banner'];
		/** Whoever keeps the entries is asked for the songs of a medley that has none yet. */
		canEdit: boolean;
	} = $props();

	// A medley's composers: the first two and "und mehr", which opens the rest.
	let allComposers = $state<string | null>(null);
	const composers = $derived.by(() => {
		const short = shortComposers(piece.composer);
		return allComposers === piece.id ? { names: splitList(piece.composer), more: 0, total: short.names.length + short.more } : { ...short, total: short.names.length + short.more };
	});

	// A picture that has to be looked up first comes after the page (#634); until then, the drawing.
	const picture = arriving(
		() => banner.picture,
		() => piece.id
	);
	// A picture that doesn't load (Wikimedia unreachable) gives way to the genre's poster.
	let failed = $state<string | null>(null);
	const shown = $derived(failed === piece.id || !picture.value || (!picture.value.film && !picture.value.portrait) ? null : picture.value);
	/** The same picture, large and out of focus, colours the banner; a logo or an icon has too little of its own for that. */
	const backdrop = $derived(shown && !shown.film ? shown.portrait?.src : undefined);
</script>

<header class="hero">
	{#if backdrop}<img class="backdrop" data-decoration src={backdrop} alt="" aria-hidden="true" />{/if}
	<div class="cover"><PieceCover art={banner.art} picture={shown} onfail={() => (failed = piece.id)} /></div>
	{#if piece.composer || piece.catalogue}
		<p class="eyebrow">
			<!-- Each composer of a list links to all of their works. -->
			{#each composers.names as name, i (name)}{#if i}{', '}{/if}<a href="/stuecke?komponist={encodeURIComponent(name)}" title={t.piece.allBy(name)}>{name}</a>{/each}
			{#if composers.more}<button class="more-composers" type="button" title={t.piece.allComposers(composers.total)} onclick={() => (allComposers = piece.id)}>{t.pieces.moreComposers}</button>{/if}
			{#if piece.composer && piece.catalogue}·{/if}
			{piece.catalogue ?? ''}
		</p>
	{/if}
	<div class="title">
		<h1>{piece.title}</h1>
		{#if piece.subtitle}<p class="subtitle">{piece.subtitle}</p>{/if}
	</div>
	<div class="facts">
		<span>{piece.status === 'none' ? t.pieces.status.none : [t.pieces.parts(piece.partCount), piece.info.duration && t.piece.lasts(piece.info.duration)].filter(Boolean).join(' · ')}</span>
		{#each piece.programs as program (program)}<span class="pill"><Icon name="music" size={14} />{program}</span>{/each}
		{#if piece.category}<span class="pill">{piece.category}</span>{/if}
		{#if canEdit && !piece.contents.length && isMedley(piece.title)}<a class="pill" href="/stuecke/{piece.id}/bearbeiten#medley-inhalt"><Icon name="plus" size={14} />{t.piece.addContents}</a>{/if}
	</div>
	{#if piece.contents.length}<div class="contents"><PieceSongs {piece} /></div>{/if}
</header>

<style>
	/* On a phone the cover with the composer beside it, the title below across the whole card. */
	.hero {
		position: relative;
		display: grid;
		grid-template-columns: 112px minmax(0, 1fr);
		grid-template-areas:
			'cover eyebrow'
			'cover facts'
			'title title'
			'contents contents';
		gap: var(--space-2) var(--space-4);
		padding: var(--space-5);
		background: linear-gradient(115deg, var(--hero-from) 35%, var(--hero-to));
		color: var(--hero-ink);
		isolation: isolate;
		overflow: hidden;
	}

	/* Dark enough that the light text on it stays readable, whatever the picture. */
	.backdrop {
		position: absolute;
		top: -60px;
		left: -60px;
		z-index: -1;
		width: calc(100% + 120px);
		max-width: none;
		height: calc(100% + 120px);
		object-fit: cover;
		object-position: 50% 30%;
		filter: blur(36px) saturate(1.5) brightness(0.5);
		opacity: 0.85;
		pointer-events: none;
	}

	.cover {
		grid-area: cover;
	}

	.title {
		grid-area: title;
		max-width: 46rem;
		margin-top: var(--space-2);
	}

	.hero h1 {
		margin: 0;
		color: inherit;
		text-wrap: balance;
		overflow-wrap: break-word;
	}

	.subtitle {
		margin: var(--space-1) 0 0;
		font-size: var(--text-lg);
		text-wrap: balance;
		opacity: 0.92;
	}

	.eyebrow {
		grid-area: eyebrow;
		align-self: end;
		margin: 0;
		font-weight: 600;
		opacity: 0.92;
	}

	.contents {
		grid-area: contents;
		min-width: 0;
		margin-top: var(--space-2);
	}

	@media (min-width: 640px) {
		.hero {
			grid-template-columns: 200px minmax(0, 1fr);
			grid-template-rows: 1fr auto auto auto 1fr;
			grid-template-areas:
				'cover eyebrow'
				'cover title'
				'cover facts'
				'cover contents'
				'cover .';
			gap: var(--space-2) var(--space-6);
			padding: var(--space-6);
		}

		/* With songs the text is taller than the cover: it starts at the top, without a gap below. */
		.hero:has(.contents) {
			grid-template-rows: repeat(4, auto) minmax(0, 1fr);
		}

		.title {
			margin-top: 0;
		}
	}

	.eyebrow a {
		text-decoration: underline;
		text-decoration-color: color-mix(in oklab, currentColor 40%, transparent);
		text-underline-offset: 3px;
	}

	.eyebrow a:hover {
		text-decoration-color: currentColor;
	}

	/* "und mehr" after a medley's first two composers: reads on, opens the rest. */
	.more-composers {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		text-decoration: underline dotted;
		text-decoration-color: color-mix(in oklab, currentColor 50%, transparent);
		text-underline-offset: 3px;
	}

	.more-composers:hover {
		text-decoration-color: currentColor;
	}

	.facts {
		grid-area: facts;
		align-self: start;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		margin-top: var(--space-1);
		font-size: var(--text-md);
	}

	.pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 12px;
		border-radius: var(--radius-pill);
		background: color-mix(in oklab, var(--hero-ink) 16%, transparent);
		font-size: var(--text-xs);
		font-weight: 650;
	}
</style>
