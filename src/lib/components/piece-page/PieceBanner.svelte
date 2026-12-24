<script lang="ts">
	import { arriving } from '#lib/arriving.svelte.ts';
	import { logoLook, type LogoLook } from '#lib/music/logo-look.ts';
	import { shortComposers } from '#lib/repertoire/contents.ts';
	import { splitList } from '#lib/repertoire/lists.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import PieceArt from '../PieceArt.svelte';
	import type { Piece, PieceData } from './types.ts';

	/** The banner in the orchestra's colour: the piece's name beside its composer's portrait, a film's logo or a drawing for the genre. */
	let { piece, banner }: { piece: Piece; banner: PieceData['banner'] } = $props();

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
	// A portrait that doesn't load (Wikimedia unreachable) gives way to the drawing.
	let portraitFailed = $state<string | null>(null);
	const portrait = $derived(portraitFailed === piece.id ? null : (picture.value?.portrait ?? null));
	// The same for a film's logo or icon (#312).
	let filmFailed = $state<string | null>(null);
	const film = $derived(filmFailed === piece.id ? null : (picture.value?.film ?? null));
	/** How the logo sits on the banner, measured once it has loaded. */
	let look = $state<LogoLook | null>(null);
	/** Measures the logo when it has loaded, also when it was already there before the page woke up. */
	function measured(img: HTMLImageElement) {
		const run = () => (look = measureLogo(img));
		if (img.complete && img.naturalWidth) run();
		img.addEventListener('load', run);
		return { destroy: () => img.removeEventListener('load', run) };
	}
	function measureLogo(img: HTMLImageElement): LogoLook | null {
		try {
			const size = 48;
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = size;
			const context = canvas.getContext('2d', { willReadFrequently: true });
			if (!context) return null;
			context.drawImage(img, 0, 0, size, size);
			return logoLook(context.getImageData(0, 0, size, size).data, size);
		} catch {
			// A picture from elsewhere that may not be read: shown as it is.
			return 'light';
		}
	}
</script>

<header class="hero">
	{#if film}
		<img
			data-decoration
			class="film {film.kind} {film.kind === 'logo' ? (look ?? 'measuring') : ''}"
			src={film.src}
			alt={film.band ? t.piece.bandPicture(film.name) : film.musical ? t.piece.musicalPicture(film.name) : t.piece.filmPicture(film.name)}
			use:measured
			onerror={() => (filmFailed = piece.id)}
		/>
		<a class="credit" href={film.source} target="_blank" rel="noopener noreferrer">{film.kind === 'icon' ? t.piece.iconCredit : t.piece.portraitCredit}</a>
	{:else if portrait}
		<img data-decoration class="portrait" src={portrait.src} alt={t.piece.portrait(portrait.name)} onerror={() => (portraitFailed = piece.id)} />
		<a class="credit" href={portrait.source} target="_blank" rel="noopener noreferrer">{t.piece.portraitCredit}</a>
	{:else}
		<div class="art"><PieceArt art={picture.value?.film?.musical ? 'musical' : banner.art} /></div>
	{/if}
	<div class="hero-text">
		{#if piece.composer || piece.catalogue}
			<p class="eyebrow">
				<!-- Each composer of a list links to all of their works. -->
				{#each composers.names as name, i (name)}{#if i}{', '}{/if}<a href="/stuecke?komponist={encodeURIComponent(name)}" title={t.piece.allBy(name)}>{name}</a>{/each}
				{#if composers.more}<button class="more-composers" type="button" title={t.piece.allComposers(composers.total)} onclick={() => (allComposers = piece.id)}>{t.pieces.moreComposers}</button>{/if}
				{#if piece.composer && piece.catalogue}·{/if}
				{piece.catalogue ?? ''}
			</p>
		{/if}
		<h1>{piece.title}</h1>
		<div class="facts">
			<span>{piece.status === 'none' ? t.pieces.status.none : t.pieces.parts(piece.partCount)}</span>
			{#each piece.programs as program (program)}<span class="pill"><Icon name="music" size={14} />{program}</span>{/each}
			{#if piece.category}<span class="pill">{piece.category}</span>{/if}
		</div>
	</div>
</header>

<style>
	.hero {
		position: relative;
		display: grid;
		padding: var(--space-6) var(--space-5) var(--space-5);
		background: linear-gradient(115deg, var(--hero-from) 35%, var(--hero-to));
		color: var(--hero-ink);
		overflow: hidden;
	}

	/* The picture on the right, fading into the banner towards the text. */
	.portrait,
	.film,
	.art {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		pointer-events: none;
		mask-image: linear-gradient(to right, transparent, var(--brand-ink) 50%);
	}

	/* The portrait takes the banner's colour (luminosity blend), so any portrait suits any orchestra. */
	.portrait {
		width: min(42%, 280px);
		height: 100%;
		object-fit: cover;
		object-position: 50% 20%;
		filter: grayscale(1) contrast(1.08);
		mix-blend-mode: luminosity;
		opacity: 0.9;
	}

	/* A film's title logo (#312): whole, not cropped, in the banner's ink so any logo suits any orchestra. */
	.film {
		width: min(44%, 300px);
		height: 100%;
		padding: var(--space-5) var(--space-5) var(--space-6) 0;
		object-fit: contain;
		object-position: right center;
	}

	/* Logos in the banner's light ink: whatever their colours, they read on any orchestra's colour. */
	.film.logo {
		opacity: 0.9;
		transition: opacity var(--fast) var(--ease);
	}

	.film.logo.measuring {
		opacity: 0;
	}

	.film.logo.light {
		filter: grayscale(1) brightness(1.15);
	}

	.film.logo.dark {
		filter: grayscale(1) invert(1);
	}

	/*
	 * A logo on a plain background of its own (Interstellar's white on black): the background
	 * blends away (screen keeps only what's lighter than black), a light one turned dark first,
	 * and the edges fade out all round, so no box shows.
	 */
	.film.logo.on-dark,
	.film.logo.on-light {
		mix-blend-mode: screen;
		opacity: 0.85;
		mask-image: radial-gradient(ellipse 80% 70% at 65% 50%, var(--brand-ink) 55%, transparent 100%);
	}

	.film.logo.on-dark {
		filter: grayscale(1) contrast(1.4);
	}

	.film.logo.on-light {
		filter: grayscale(1) invert(1) contrast(1.4);
	}

	/* A photo (a musical's production) like a composer's portrait: the banner's colour, fading in. */
	.film.logo.photo {
		width: min(42%, 280px);
		padding: 0;
		object-fit: cover;
		object-position: center;
		filter: grayscale(1) contrast(1.08);
		mix-blend-mode: luminosity;
		opacity: 0.75;
	}

	/* An icon keeps its colours, a little quieter than a picture. */
	.film.icon {
		width: min(36%, 200px);
		opacity: 0.8;
	}

	.art {
		display: grid;
		align-items: center;
		width: min(40%, 220px);
		padding: var(--space-4) var(--space-5) var(--space-4) 0;
		color: var(--hero-ink);
		opacity: 0.22;
	}

	.credit {
		position: absolute;
		right: var(--space-3);
		bottom: var(--space-2);
		padding: 1px 6px;
		border-radius: var(--radius-xs);
		background: color-mix(in oklab, var(--hero-to) 80%, transparent);
		color: var(--hero-ink);
		font-size: var(--text-2xs);
	}

	.credit:hover {
		text-decoration: underline;
	}

	/* Room for the picture, so a long title doesn't run into the face. */
	.hero-text {
		position: relative;
		display: grid;
		gap: var(--space-2);
		max-width: 46rem;
		padding-right: min(32%, 200px);
	}

	.hero h1 {
		margin: 0;
		color: inherit;
		text-wrap: balance;
	}

	.eyebrow {
		margin: 0;
		font-weight: 600;
		opacity: 0.92;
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
