<script lang="ts" module>
	/** In the orchestra's colour, black, or black lines on nothing: for the copier, on coloured paper too. */
	export const COVERS = ['colour', 'black', 'copy'] as const;
	export type CoverKind = (typeof COVERS)[number];
</script>

<script lang="ts">
	import { page } from '$app/state';
	import * as t from '#lib/i18n/texts.ts';
	import ArchTitle from './ArchTitle.svelte';
	import Emblem from './Emblem.svelte';
	import Vine from './Vine.svelte';

	/**
	 * The Programmheft's front page, a whole A4 sheet that looks like the concert's poster
	 * (.impeccable/design-full.md, "Print").
	 */
	let {
		kind,
		colours,
		concert
	}: {
		kind: CoverKind;
		/** The orchestra's cover colour and the text on it (branding.ts, coverColours). */
		colours: { field: string; ink: string };
		concert: { title: string; date?: string; starts?: string; location?: string; partners: string[] };
	} = $props();
	const bold = $derived(page.data.brand.look === 'bold');
	const place = $derived(concert.location?.split(/\s*,\s*/) ?? []);
</script>

<header class="cover {kind}" style:--cover-field={colours.field} style:--cover-ink={colours.ink}>
	{#if bold}
		{#if kind !== 'copy'}<div class="watermark"><Emblem /></div>{/if}
		<Vine />
		<Vine end />
	{/if}
	<div class="badge"><Emblem /></div>
	<div class="title"><ArchTitle title={concert.title} /></div>
	<div class="who">
		<p class="orchestra">{page.data.orchestraName}</p>
		{#if concert.partners.length}<p>{t.partners.with(concert.partners)}</p>{/if}
	</div>
	{#if concert.date || concert.starts}
		<div class="when">
			{#if concert.date}<p>{concert.date}</p>{/if}
			{#if concert.starts}<p>{t.factsPrint.startTime(concert.starts)}</p>{/if}
		</div>
	{/if}
	{#if place.length}
		<div class="where">
			<p class="place">{place[0]}</p>
			{#if place.length > 1}<p>{place.slice(1).join(', ')}</p>{/if}
		</div>
	{/if}
	<p class="label">{t.factsPrint.coverLabel}</p>
</header>

<style>
	/* Every size is a share of the sheet's width, so the preview is the print, only smaller. */
	.cover {
		/* Size containment also keeps the sheet in one piece when printed. */
		container-type: size;
		width: 100%;
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		aspect-ratio: 210 / 296.9;
		overflow: hidden;
		isolation: isolate;
		padding: 6%;
		background: var(--field);
		color: var(--accent-ink);
		font-family: var(--font-display);
		font-weight: 600;
		line-height: 1.15;
		text-align: center;
		text-wrap: balance;
		print-color-adjust: exact;
		-webkit-print-color-adjust: exact;
	}

	.colour {
		--field: var(--cover-field);
		--accent-ink: var(--cover-ink);
		--cover-text: var(--cover-ink);
		--watermark: color-mix(in oklab, var(--cover-field) 93%, #000);
	}

	.black {
		--field: #0b0b0a;
		--accent-ink: var(--accent-dark, var(--brand));
		--cover-text: #f2eee4;
		--watermark: color-mix(in oklab, var(--accent-ink) 14%, var(--field));
	}

	.copy {
		--field: #fff;
		--accent-ink: #000;
		--cover-text: #000;
	}

	p {
		margin: 0;
	}

	.watermark {
		position: absolute;
		z-index: -1;
		top: 50%;
		left: 50%;
		width: 133%;
		color: var(--watermark);
		translate: -50% -50%;
	}

	/* A logo with colours of its own can't be drawn in a shade of the sheet. */
	.watermark :global(img) {
		opacity: 0.12;
	}

	.badge {
		width: 13cqw;
	}

	.title {
		width: 100cqw;
		margin-top: 3cqw;
	}

	.who,
	.when,
	.where {
		color: var(--cover-text);
	}

	.who {
		margin-top: 1cqw;
		font-size: 3.6cqw;
	}

	.orchestra {
		font-size: 4.6cqw;
		font-weight: 700;
	}

	.when {
		margin-top: auto;
		font-size: 8.4cqw;
		font-weight: 700;
	}

	.where {
		margin-block: 5cqw auto;
		font-size: 3.4cqw;
	}

	.place {
		font-size: 5cqw;
		font-weight: 700;
	}

	.label {
		font-size: 3.4cqw;
		font-weight: 700;
		letter-spacing: 0.18em;
		text-transform: uppercase;
	}

	/* A page of its own without margins; a browser that can't do that prints it a little smaller. */
	@page cover {
		margin: 0;
	}

	@media print {
		.cover {
			page: cover;
			break-after: page;
		}
	}
</style>
