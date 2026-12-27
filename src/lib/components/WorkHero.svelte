<script lang="ts">
	import { pieceArt } from '#lib/music/piece-art.ts';
	import { splitList } from '#lib/repertoire/lists.ts';
	import * as t from '#lib/i18n/texts.ts';
	import PieceArt from './PieceArt.svelte';

	/**
	 * A piece being entered or checked, as its page will greet people: the title in the orchestra's
	 * colour beside its composer's portrait, or a drawing for its genre.
	 */
	let {
		title,
		subtitle,
		composer,
		catalogue,
		genre,
		portraitOf = composer,
		level = 2
	}: {
		title: string;
		subtitle?: string;
		composer?: string;
		catalogue?: string;
		genre?: string;
		/** Whose portrait to ask for, where the composer is still being typed. */
		portraitOf?: string;
		level?: 1 | 2;
	} = $props();

	const art = $derived(pieceArt({ genre, title }));
	// Film music, Christmas and the like have a drawing of their own; the others show who wrote them.
	const drawn = $derived(art !== 'staff' && art !== 'violin');
	const names = $derived(splitList(portraitOf));
	const src = $derived(!drawn && names.length === 1 ? `/api/portraet?komponist=${encodeURIComponent(names[0])}` : null);
	/** The portrait that has loaded: until then, and where there is none, the drawing shows. */
	let loaded = $state<string | null>(null);
	/** A picture there before the page woke up fires no event any more. */
	const watch = (img: HTMLImageElement) => {
		if (img.complete && img.naturalWidth) loaded = src;
	};
</script>

<div class="hero">
	{#if src}
		{#key src}
			<img data-decoration class="portrait" class:loaded={loaded === src} {src} alt="" onload={() => (loaded = src)} {@attach watch} />
		{/key}
	{/if}
	{#if !src || loaded !== src}<div class="art"><PieceArt {art} /></div>{/if}
	<div class="text">
		<svelte:element this={`h${level}`} class="title">{title || t.newPiece.untitled}</svelte:element>
		{#if subtitle}<p class="subtitle">{subtitle}</p>{/if}
		{#if composer || catalogue}<p>{[composer, catalogue].filter(Boolean).join(' · ')}</p>{/if}
	</div>
</div>

<style>
	.hero {
		position: relative;
		display: grid;
		align-items: end;
		min-height: 150px;
		padding: var(--space-5);
		background: linear-gradient(115deg, var(--hero-from) 35%, var(--hero-to));
		color: var(--hero-ink);
		overflow: hidden;
	}

	/* Fading into the banner towards the text, in its colour, as on the piece's page. */
	.portrait,
	.art {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		pointer-events: none;
		mask-image: linear-gradient(to right, transparent, var(--brand-ink) 50%);
	}

	.portrait {
		width: min(42%, 240px);
		height: 100%;
		object-fit: cover;
		object-position: 50% 20%;
		filter: grayscale(1) contrast(1.08);
		mix-blend-mode: luminosity;
		opacity: 0;
		transition: opacity var(--fast) var(--ease);
	}

	.portrait.loaded {
		opacity: 0.9;
	}

	.art {
		display: grid;
		align-items: center;
		width: min(40%, 170px);
		padding: var(--space-3) var(--space-4) var(--space-3) 0;
		opacity: 0.3;
	}

	.text {
		position: relative;
		display: grid;
		gap: var(--space-1);
		padding-right: min(32%, 170px);
	}

	.title {
		margin: 0;
		color: inherit;
		font-family: var(--font-display);
		font-size: var(--text-3xl);
		line-height: 1.1;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}

	.subtitle {
		font-size: var(--text-lg);
	}

	p {
		margin: 0;
		font-weight: 600;
		opacity: 0.92;
	}
</style>
