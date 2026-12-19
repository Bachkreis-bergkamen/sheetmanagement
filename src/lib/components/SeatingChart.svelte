<script lang="ts">
	import type { Snippet } from 'svelte';
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { glyphOf } from '#lib/music/instrument-glyph.ts';
	import InstrumentGlyph from './InstrumentGlyph.svelte';
	import { layoutSeating, MARKER, type SeatingFamily, type SeatingOverrides, type SeatingSection } from '#lib/music/seating.ts';

	/**
	 * Sections drawn as a seating plan: the conductor in front, the players on half rings around
	 * them, each family in its usual place and colour, labelled the way scores abbreviate. A ringed
	 * chair is one that is needed and missing; a dashed one isn't sure yet; a chair with a mark
	 * (a player's initials) shows it in place of the instrument. A piece's Besetzung (#249) and a
	 * concert's Bestuhlung from its sign-ups both draw with it.
	 */
	let {
		sections,
		overrides = config.seating?.overrides,
		conductor,
		most = 24,
		children
	}: {
		sections: SeatingSection[];
		/** A concert's or the orchestra's own spots for sections. */
		overrides?: SeatingOverrides;
		/** The figure in front: its name on hover, under it, and ringed when missing. */
		conductor: { title: string; short: string; warn: boolean };
		/** At most this many pixels a seat: larger where the plan is the page's subject. */
		most?: number;
		/** More for the caption: the plan as text for screen readers, what's missing. */
		children?: Snippet;
	} = $props();

	/** Never fewer: a large orchestra on a phone scrolls sideways rather than shrink past reading. */
	const LEAST = 19;
	/** Labels never smaller than this on screen. */
	const LEGIBLE = 10.5;
	let width = $state(0);
	const fit = (w: number) => (width ? Math.max(LEAST, Math.min(most, width / w)) : most);
	const plan = $derived.by(() => {
		const first = layoutSeating(sections, { overrides });
		const scale = fit(first.box.w);
		const labelSize = Math.max(0.36, LEGIBLE / scale);
		return labelSize > 0.36 ? layoutSeating(sections, { overrides, labelSize }) : first;
	});
	const scale = $derived(fit(plan.box.w));
	/** Scrolling sideways, it starts with the conductor in the middle. */
	let scroller: HTMLDivElement | undefined = $state();
	$effect(() => {
		const wide = plan.box.w * scale > width;
		if (!scroller || !wide) return;
		const frame = requestAnimationFrame(() => {
			if (scroller) scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;
		});
		return () => cancelAnimationFrame(frame);
	});
	/** The instruments' drawings in the chairs, as long as they're big enough to make out. */
	const ICON = MARKER * 1.25;
	const icons = $derived(ICON * scale >= 9);
	const instrumentOf = $derived(new Map(sections.map((section) => [section.id, section.instrument])));

	/** A half ring's floor, out to radius r. */
	const zone = (r: number) => `M${-r} 0A${r} ${plan.flat * r} 0 0 1 ${r} 0Z`;
	const families_shown = $derived([...new Set(plan.seats.map((seat) => seat.family))] as SeatingFamily[]);
	const familyName = (family: SeatingFamily) => (t.piece.groups as Record<string, string>)[family] ?? family;
</script>

<figure class="seating">
	<div class="plan" bind:clientWidth={width} bind:this={scroller}>
		<svg
			viewBox="{plan.box.x} {plan.box.y} {plan.box.w} {plan.box.h}"
			width={plan.box.w * scale}
			height={plan.box.h * scale}
			aria-hidden="true"
		>
			<!-- The zones, back to front: each nearer one painted over the one behind. -->
			{#each plan.zones as each, i (i)}
				<path class="zone" class:alt={(plan.zones.length - i) % 2 === 0} d={zone(each.r)} />
			{/each}
			<g class="conductor" class:warn={conductor.warn}>
				<title>{conductor.title}</title>
				<path class="podium" d="M-0.7 0.05A0.7 0.55 0 0 1 0.7 0.05Z" />
				<circle r="0.4" cy="-0.05" />
				<text y="0.82" font-size={plan.labels[0]?.h ?? 0.36}>{conductor.short}</text>
			</g>
			{#each plan.seats as seat (seat.id)}
				<g class="seat fam-{seat.family}" class:warn={seat.warn} class:solo={seat.solo} class:tentative={seat.tentative} class:free={seat.free}>
					<title>{seat.title}</title>
					<circle cx={seat.x} cy={seat.y} r={MARKER} />
					{#if seat.mark}
						<text class="mark" x={seat.x} y={seat.y} font-size={MARKER * 0.95}>{seat.mark}</text>
					{:else if icons && !seat.free}
						<InstrumentGlyph glyph={glyphOf(instrumentOf.get(seat.section) ?? '')} size={ICON} x={seat.x - ICON / 2} y={seat.y - ICON / 2} />
					{/if}
				</g>
			{/each}
			{#each plan.labels as label (label.section)}
				<text class="label fam-{label.family}" class:warn={label.warn} x={label.x} y={label.y} font-size={label.h * 0.92}>{label.text}</text>
			{/each}
		</svg>
	</div>
	<figcaption>
		<!-- Which colour is which family. -->
		<ul class="legend" aria-hidden="true">
			{#each families_shown as family (family)}
				<li><span class="dot fam-{family}"></span>{familyName(family)}</li>
			{/each}
		</ul>
		{@render children?.()}
	</figcaption>
</figure>

<style>
	.seating {
		/* The families: distinct, quiet, readable on paper and at night. */
		--fam-streicher: oklch(0.6 0.1 50);
		--fam-holz: oklch(0.6 0.09 150);
		--fam-blech: oklch(0.68 0.11 88);
		--fam-schlagwerk: oklch(0.58 0.08 255);
		--fam-tasten: oklch(0.58 0.08 320);
		--fam-gesang: oklch(0.6 0.1 15);
		--fam-sonstige: var(--text-muted);
		--fam-partitur: var(--text-muted);

		display: grid;
		gap: var(--space-3);
		margin: 0;
	}

	.plan {
		display: flex;
		width: 100%;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: thin;
	}

	svg {
		display: block;
		flex: none;
		margin-inline: auto;
		overflow: visible;
	}

	.zone {
		fill: var(--surface-2);
		stroke: var(--border);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}

	.zone.alt {
		fill: color-mix(in oklab, var(--surface-2) 45%, var(--surface));
	}

	.podium {
		fill: var(--accent-soft);
	}

	.conductor circle {
		fill: var(--text);
	}

	.conductor text,
	.label {
		fill: var(--text);
		font-weight: 650;
		text-anchor: middle;
		dominant-baseline: central;
		paint-order: stroke;
		stroke: var(--surface);
		stroke-width: 3px;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.label {
		fill: color-mix(in oklab, var(--fam) 55%, var(--text));
	}

	.seat circle {
		fill: var(--fam);
		stroke: var(--surface);
		stroke-width: 1.5;
		vector-effect: non-scaling-stroke;
	}

	/* The instrument's drawing, cut out of the family's colour. */
	.seat {
		color: var(--surface);
	}

	/* Soloists out front: a ring of the accent. */
	.seat.solo circle {
		stroke: var(--accent);
		stroke-width: 2;
	}

	/* Written for, but no part to play from. */
	.seat.warn circle,
	.conductor.warn circle {
		fill: var(--surface);
		stroke: var(--warn);
		stroke-width: 2.5;
	}

	.seat.warn {
		color: var(--warn);
	}

	/* Not sure yet: the chair's outline, dashed. */
	.seat.tentative circle {
		fill: color-mix(in oklab, var(--fam) 25%, var(--surface));
		stroke: var(--fam);
		stroke-width: 1.5;
		stroke-dasharray: 3 2;
	}

	.seat.tentative {
		color: var(--text);
	}

	/* Kept free on purpose: only the chair's outline. */
	.seat.free circle {
		fill: var(--surface);
		stroke: var(--text-muted);
		stroke-width: 1;
		stroke-dasharray: 1.5 2;
	}

	/* A player's initials in the chair. */
	.seat text.mark {
		fill: currentColor;
		font-weight: 700;
		text-anchor: middle;
		dominant-baseline: central;
		letter-spacing: -0.02em;
	}

	.label.warn,
	.conductor.warn text {
		fill: var(--warn);
	}

	.fam-streicher {
		--fam: var(--fam-streicher);
	}
	.fam-holz {
		--fam: var(--fam-holz);
	}
	.fam-blech {
		--fam: var(--fam-blech);
	}
	.fam-schlagwerk {
		--fam: var(--fam-schlagwerk);
	}
	.fam-tasten {
		--fam: var(--fam-tasten);
	}
	.fam-gesang {
		--fam: var(--fam-gesang);
	}
	.fam-sonstige,
	.fam-partitur {
		--fam: var(--fam-sonstige);
	}

	figcaption {
		display: contents;
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--fam);
	}

</style>
