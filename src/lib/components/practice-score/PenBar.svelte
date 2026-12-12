<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { MARK_COLORS, MARK_SYMBOLS, strokePath, SYMBOL_SIZE, symbolLines, type MarkSymbol } from '#lib/practice/marks.ts';
	import type { PageMarks } from '#lib/practice/page-marks.svelte.ts';
	import type { Pen } from '#lib/practice/pen.svelte.ts';
	import { penStatus } from '#lib/practice/pen-status.ts';
	import type { SectionOffers } from '#lib/practice/section-offers.svelte.ts';
	import Icon from '../Icon.svelte';

	/**
	 * The pen's bar in the practice viewer (PracticeScore): the colours, the eraser, the symbols,
	 * undo and clear, offering the marks to the section, and how saving goes.
	 */
	let {
		pen,
		own,
		section,
		page,
		share: canShare
	}: {
		pen: Pen;
		own: PageMarks;
		section: SectionOffers;
		/** The page the pen works on. */
		page: number;
		/** Off for a part nobody in the member's section plays. */
		share: boolean;
	} = $props();

	const current = $derived(own.on(page));
	const status = $derived(penStatus({ refused: own.refused, saving: own.saving, fullness: own.fullness(page), shared: !!section.shared }));
	const statusText = $derived(status === 'failed' ? t.practice.marks.failed(own.failure) : t.practice.marks[status]);

	/** A symbol's button: its glyph in a 24 × 24 box, 10 to a symbol unit. */
	const preview = (symbol: MarkSymbol) => symbolLines(symbol, 0, 0, 1).map((line) => strokePath(line.map((n) => 12 + (n / SYMBOL_SIZE) * 10), 1, 1));

	function clear() {
		if (!current.length || !confirm(t.practice.marks.confirmClear)) return;
		own.change(page, []);
	}
	function share() {
		if (confirm(t.practice.share.confirm)) section.share();
	}
	function unshare() {
		if (confirm(t.practice.share.confirmUnshare)) section.unshare();
	}
</script>

<div class="bar pen" role="toolbar" aria-label={t.practice.marks.title}>
	<!-- On a phone one row that scrolls sideways, so the page stays in view while drawing. -->
	<div class="strip">
		<div class="group">
			{#each MARK_COLORS as each (each)}
				<button
					type="button"
					class="swatch {each}"
					class:on={pen.ink === each && pen.tool !== 'eraser'}
					aria-pressed={pen.ink === each && pen.tool !== 'eraser'}
					onclick={() => pen.pick(each)}
					title={t.practice.marks[each]}
				>
					<span class="dot"></span><span class="label">{t.practice.marks[each]}</span>
				</button>
			{/each}
			<button type="button" class="tool text" class:on={pen.tool === 'eraser'} aria-pressed={pen.tool === 'eraser'} onclick={() => pen.choose('eraser')}>{t.practice.marks.eraser}</button>
		</div>
		<!-- Symbols: a tap on the page places one; they hardly fill the page, as lines do. -->
		<div class="group symbols" role="group" aria-label={t.practice.marks.symbolsTitle}>
			{#each MARK_SYMBOLS as each (each)}
				<button
					type="button"
					class="tool symbol {pen.ink}"
					class:on={pen.tool === each}
					aria-pressed={pen.tool === each}
					onclick={() => pen.choose(each)}
					title={t.practice.marks.symbols[each]}
					aria-label={t.practice.marks.symbols[each]}
				>
					<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
						{#each preview(each) as d, i (i)}<path {d} />{/each}
					</svg>
				</button>
			{/each}
		</div>
		<div class="group">
			<button type="button" class="tool text" onclick={() => own.undo(page)}>{t.practice.marks.undo}</button>
			<button type="button" class="tool text" onclick={clear} disabled={!current.length}>{t.practice.marks.clear}</button>
			{#if canShare}
				<button type="button" class="tool text" class:on={!!section.shared} aria-pressed={!!section.shared} onclick={() => (section.shared ? unshare() : share())}>
					<Icon name="users" size={15} />{section.shared ? t.practice.share.unshare : t.practice.share.share}
				</button>
			{/if}
		</div>
	</div>
	<span class="state" class:failed={own.saving === 'failed' || own.refused} role="status">{statusText}</span>
</div>

<style>
	.dot {
		width: 14px;
		height: 14px;
		border-radius: 50%;
	}

	.graphite .dot {
		background: var(--mark-graphite);
	}

	.red .dot {
		background: var(--mark-red);
	}

	.blue .dot {
		background: var(--mark-blue);
	}

	.symbol svg {
		fill: none;
		stroke: var(--mark-graphite);
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.symbol.red svg {
		stroke: var(--mark-red);
	}

	.symbol.blue svg {
		stroke: var(--mark-blue);
	}

	.state {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.state.failed {
		color: var(--danger);
	}

	/* The bar's buttons in one piece; on a phone they scroll sideways in one row. */
	.strip {
		display: contents;
	}

	@media (max-width: 560px) {
		/* The colour's name stays the button's name for screen readers; only the dot shows. */
		.swatch .label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}

		.bar.pen {
			display: grid;
			gap: var(--space-1);
		}

		.strip {
			display: flex;
			gap: var(--space-3);
			padding-bottom: var(--space-1);
			overflow-x: auto;
			overscroll-behavior-x: contain;
			scrollbar-width: none;
		}

		.strip .group {
			flex: none;
			flex-wrap: nowrap;
		}
	}
</style>
