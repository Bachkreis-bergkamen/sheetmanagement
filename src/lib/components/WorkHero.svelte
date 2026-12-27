<script lang="ts">
	import { pieceArt } from '#lib/music/piece-art.ts';
	import { splitList } from '#lib/repertoire/lists.ts';
	import * as t from '#lib/i18n/texts.ts';
	import PieceCover from './piece-page/PieceCover.svelte';

	/**
	 * A piece being entered or checked, as its page will greet people: the title in the orchestra's
	 * colour beside its cover, which is the composer's portrait or a small poster for its genre.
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
	const names = $derived(splitList(portraitOf));
	/** Films and musicals keep their poster, as their page shows no composer. Only pictures that need no credit: there is no room for one here. */
	const src = $derived(
		art !== 'filmmusik' && art !== 'musical' && names.length === 1 ? `/api/portraet?${new URLSearchParams({ komponist: names[0], gemeinfrei: '' })}` : null
	);
	/** The portrait that has loaded: until then, and where there is none, the poster shows. */
	let loaded = $state<string | null>(null);
	$effect(() => {
		if (!src) return;
		const asked = src;
		const image = new Image();
		image.onload = () => (loaded = asked);
		image.src = asked;
		return () => (image.onload = null);
	});
	const picture = $derived(src && loaded === src ? { film: null, portrait: { src, name: names[0], source: '', author: undefined, licence: undefined } } : null);
</script>

<div class="hero">
	<div class="cover"><PieceCover {art} {picture} onfail={() => (loaded = null)} /></div>
	<div class="text">
		<svelte:element this={`h${level}`} class="title">{title || t.newPiece.untitled}</svelte:element>
		{#if subtitle}<p class="subtitle">{subtitle}</p>{/if}
		{#if composer || catalogue}<p>{[composer, catalogue].filter(Boolean).join(' · ')}</p>{/if}
	</div>
</div>

<style>
	.hero {
		display: grid;
		grid-template-columns: 96px minmax(0, 1fr);
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-5);
		background: linear-gradient(115deg, var(--hero-from) 35%, var(--hero-to));
		color: var(--hero-ink);
	}

	.text {
		display: grid;
		gap: var(--space-1);
	}

	@media (min-width: 640px) {
		.hero {
			grid-template-columns: 140px minmax(0, 1fr);
			gap: var(--space-5);
		}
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
