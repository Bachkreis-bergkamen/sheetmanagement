<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { FloatingBar } from '#lib/practice/floating-bar.svelte.ts';
	import type { OpenTools } from '#lib/practice/open-tools.svelte.ts';
	import { VIEWS, type Mode, type View } from '#lib/practice/page-view.ts';
	import { MAX_ZOOM, ZOOM_STEP, type PageZoom } from '#lib/practice/page-zoom.svelte.ts';
	import type { Pen } from '#lib/practice/pen.svelte.ts';
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';

	/**
	 * The practice viewer's toolbar (PracticeScore): turning pages, the view, the zoom, the pen,
	 * the tools, full screen and printing. On a phone two rows, with the view, zoom and printing
	 * behind one button.
	 */
	let {
		extra,
		showing,
		page,
		pages,
		canBack,
		canForward,
		onback,
		onforward,
		mode,
		view,
		onview,
		zoom,
		onzoom,
		pen,
		penAllowed,
		tools,
		toolbox,
		full,
		onfull,
		printable,
		canPrint,
		printing,
		onprint,
		bar,
		hideable,
		onhide
	}: {
		extra?: Snippet;
		/** The pages shown now: one, or two side by side. */
		showing: number[];
		page: number;
		pages: number;
		canBack: boolean;
		canForward: boolean;
		onback: () => void;
		onforward: () => void;
		/** The view as shown: "auto" resolved. */
		mode: Mode;
		/** The view chosen on this device. */
		view: View;
		onview: (next: View) => void;
		zoom: PageZoom;
		onzoom: (next: number) => void;
		pen: Pen;
		penAllowed: boolean;
		tools: { value: string; label: string }[];
		toolbox: OpenTools;
		full: boolean;
		onfull: () => void;
		printable: boolean;
		canPrint: boolean;
		printing: boolean;
		onprint: () => void;
		bar: FloatingBar;
		/** The bar floats over the page with no room of its own: it can be put away. */
		hideable: boolean;
		onhide: () => void;
	} = $props();

	/** On a phone: the view, zoom and print buttons shown (see .more-toggle). */
	let moreOpen = $state(false);
</script>

<div class="bar main" class:more={moreOpen}>
	{#if extra}<div class="group">{@render extra()}</div>{/if}
	<div class="group pager">
		<button type="button" class="tool" onclick={onback} disabled={!canBack} aria-label={t.viewer.previous}><Icon name="back" size={16} /></button>
		<span class="pages">{showing.length > 1 ? t.viewer.spread(showing[0], showing[showing.length - 1], pages) : t.viewer.page(page, pages || 1)}</span>
		<button type="button" class="tool" onclick={onforward} disabled={!canForward} aria-label={t.viewer.next}><Icon name="chevron" size={16} /></button>
	</div>
	<div class="group">
		<label class="tool text view extra" title={t.practice.viewer.view}>
			<Icon name={mode === 'width' || mode === 'half' ? 'fitWidth' : 'fitHeight'} size={15} />
			<span class="sr-only">{t.practice.viewer.view}</span>
			<select value={view} onchange={(event) => onview(event.currentTarget.value as View)}>
				{#each VIEWS as each (each)}
					<option value={each}>{each === 'auto' ? t.practice.viewer.autoAs(t.practice.viewer.views[mode]) : t.practice.viewer.views[each]}</option>
				{/each}
			</select>
		</label>
		<span class="zoom extra" role="group" aria-label={t.practice.viewer.zoom}>
			<button type="button" class="tool" onclick={() => onzoom(zoom.level / ZOOM_STEP)} disabled={!zoom.zoomed} aria-label={t.practice.viewer.zoomOut}><Icon name="minus" size={16} /></button>
			<button type="button" class="tool text percent" onclick={() => onzoom(1)} disabled={!zoom.zoomed} aria-label={t.practice.viewer.zoomReset}>{Math.round(zoom.level * 100)} %</button>
			<button type="button" class="tool" onclick={() => onzoom(zoom.level * ZOOM_STEP)} disabled={zoom.level >= MAX_ZOOM} aria-label={t.practice.viewer.zoomIn}><Icon name="plus" size={16} /></button>
		</span>
		{#if penAllowed}
			<button type="button" class="tool text" class:on={pen.on} aria-pressed={pen.on} onclick={() => pen.toggle()}>
				<Icon name="edit" size={15} />{t.practice.marks.pen}
			</button>
		{/if}
		{#each tools as each (each.value)}
			<button type="button" class="tool text" class:on={toolbox.active === each.value} aria-expanded={toolbox.active === each.value} onclick={() => toolbox.choose(each.value)}>
				{each.label}
			</button>
		{/each}
		<button type="button" class="tool text" onclick={onfull} aria-pressed={full}>
			{full ? t.practice.viewer.exitFullscreen : t.practice.viewer.fullscreen}
		</button>
		{#if printable}
			<button type="button" class="tool extra" onclick={onprint} disabled={!canPrint || printing} aria-busy={printing} aria-label={t.practice.viewer.print} title={t.practice.viewer.print}><Icon name="print" size={16} /></button>
		{/if}
		<!-- A phone: the view, the zoom and printing behind one button, so the bar stays two rows. -->
		<button type="button" class="tool more-toggle" class:on={moreOpen} aria-expanded={moreOpen} onclick={() => (moreOpen = !moreOpen)} aria-label={t.practice.viewer.moreControls} title={t.practice.viewer.moreControls}><Icon name="dots" size={18} /></button>
		{#if full}
			<button type="button" class="tool" onclick={() => bar.move()} aria-label={bar.below ? t.practice.viewer.barTop : t.practice.viewer.barBottom} title={bar.below ? t.practice.viewer.barTop : t.practice.viewer.barBottom}><Icon name={bar.below ? 'barTop' : 'barBottom'} size={16} /></button>
		{/if}
		{#if hideable}
			<button type="button" class="tool" onclick={onhide} aria-label={t.practice.viewer.hideControls} title={t.practice.viewer.hideControls}><Icon name={bar.below ? 'down' : 'up'} size={16} /></button>
		{/if}
	</div>
</div>

<style>
	.pages {
		min-width: 7.5em;
		color: var(--text-muted);
		font-size: var(--text-sm);
		text-align: center;
	}

	.zoom {
		display: inline-flex;
		align-items: center;
	}

	.zoom .percent {
		min-width: 4.5em;
		justify-content: center;
		font-variant-numeric: tabular-nums;
	}

	/* The view: a select dressed as the other buttons. */
	.view {
		position: relative;
	}

	.view select {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	/* The more-controls button is a phone's; elsewhere the view, zoom and print sit in the bar. */
	.more-toggle {
		display: none;
	}

	@media (max-width: 560px) {
		.pages {
			min-width: 6em;
			font-size: var(--text-xs);
		}

		/* The bar: turning pages and the dots in the first row, pen, tools and full screen in the
		   second, the view, zoom and print in a third when the dots open it. */
		.bar {
			justify-content: flex-start;
			row-gap: var(--space-1);
		}

		/* In full screen the rows keep to the right, as there. */
		:global(.full) .bar {
			justify-content: flex-end;
		}

		.bar > .group {
			display: contents;
		}

		.more-toggle {
			order: 1;
			display: inline-flex;
			margin-left: auto;
		}

		/* The line break between the first row and the rest. */
		.bar::after {
			content: '';
			order: 2;
			flex-basis: 100%;
		}

		.bar > .group:not(.pager) > :not(.more-toggle) {
			order: 3;
		}

		.extra {
			display: none;
		}

		.bar.more .extra {
			order: 4;
			display: inline-flex;
		}
	}
</style>
