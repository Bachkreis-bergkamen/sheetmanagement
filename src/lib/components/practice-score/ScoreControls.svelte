<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { FloatingBar } from '#lib/practice/floating-bar.svelte.ts';
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';

	/**
	 * The practice viewer's controls above the page (PracticeScore): the toolbar, and the pen's
	 * and an offer's bars under it. In full screen they float over the page's top and fade away
	 * when quiet (see FloatingBar), with a small button to bring them back; the page gets the
	 * whole height. The pointer handlers here only wake the controls; keyboard users get them
	 * through focusin. Sits right inside the viewer's `.practice-score`.
	 */
	let {
		floating,
		bar,
		height = $bindable(0),
		box = $bindable(),
		children
	}: {
		/** In full screen, with no pen or offer bar to keep in place. */
		floating: boolean;
		bar: FloatingBar;
		height?: number;
		box?: HTMLDivElement;
		children: Snippet;
	} = $props();
</script>

{#if floating && bar.bare}
	<button type="button" class="reveal" class:below={bar.below} onclick={() => bar.wake()} aria-label={t.practice.viewer.showControls} title={t.practice.viewer.showControls}><Icon name="menu" size={18} /></button>
{/if}
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="controls"
	class:floating
	class:below={bar.below}
	class:bare={floating && bar.bare}
	bind:this={box}
	bind:offsetHeight={height}
	onfocusin={() => floating && bar.wake()}
	onpointerdown={() => floating && bar.wake()}
	onpointerenter={(event) => (bar.mouseOver = event.pointerType === 'mouse')}
	onpointerleave={() => (bar.mouseOver = false)}
	inert={floating && bar.bare}
>
	{@render children()}
</div>

<style>
	.controls {
		display: grid;
		gap: var(--space-2);
	}

	/* Full screen: the bar over the page's top, fading away when quiet. */
	.controls.floating {
		position: absolute;
		top: env(safe-area-inset-top);
		left: env(safe-area-inset-left);
		right: env(safe-area-inset-right);
		z-index: 5;
		padding: var(--space-2);
		background: color-mix(in srgb, var(--bg) 92%, transparent);
		box-shadow: var(--shadow);
		transition:
			opacity 0.25s ease,
			transform 0.25s ease;
	}

	.controls.floating.bare {
		opacity: 0;
		transform: translateY(-100%);
		pointer-events: none;
	}

	/* The bar at the bottom, where the player put it. */
	.controls.floating.below {
		top: auto;
		bottom: env(safe-area-inset-bottom);
	}

	.controls.floating.below.bare {
		transform: translateY(100%);
	}

	/* A row of their own above the page; nothing lies over the music (#235). */
	:global(.practice-score.full) > .controls {
		display: flex;
		flex: none;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-1) var(--space-2);
		padding: var(--space-1) var(--space-2);
		border-bottom: 1px solid var(--hairline);
		background: var(--surface);
	}

	:global(.practice-score.full) > .controls.below {
		order: 1;
		border-top: 1px solid var(--hairline);
		border-bottom: 0;
	}

	/* On a tablet, Safari puts its own close button over the top left corner of a full screen page. */
	@media (pointer: coarse) {
		:global(.practice-score.full) > .controls {
			padding-left: max(var(--space-2), 56px);
		}
	}

	/* The way back to the hidden bar: small and faint, in the top corner. */
	.reveal {
		position: absolute;
		top: calc(env(safe-area-inset-top) + var(--space-2));
		right: calc(env(safe-area-inset-right) + var(--space-2));
		z-index: 6;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border: 1px solid var(--hairline);
		border-radius: 50%;
		background: var(--surface);
		color: var(--text-muted);
		opacity: 0.55;
		cursor: pointer;
	}

	.reveal.below {
		top: auto;
		bottom: calc(env(safe-area-inset-bottom) + var(--space-2));
	}

	.reveal:hover,
	.reveal:focus-visible {
		opacity: 1;
	}

	/*
	 * The bars' common look (ScoreBar, PenBar, OfferBar): rows of groups of buttons. Only here,
	 * not in the tools' panel; in :where(), so each bar's own rules win over it, whatever order
	 * the styles load in.
	 */
	:where(.controls) :global(.bar) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	:global(:where(.practice-score.full)) :where(.controls) :global(.bar) {
		justify-content: flex-end;
	}

	:where(.controls) :global(.group) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
	}

	:where(.controls) :global(:is(.tool, .swatch)) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		min-width: 40px;
		height: 40px;
		padding: 0 var(--space-2);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		cursor: pointer;
	}

	:where(.controls) :global(.tool:disabled) {
		opacity: 0.4;
		cursor: default;
	}

	:where(.controls) :global(:is(.tool, .swatch).on) {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--accent);
		font-weight: 600;
	}

	/* Touch: every control a finger's width, never smaller to squeeze a row in. */
	@media (pointer: coarse) {
		:where(.controls) :global(:is(.tool, .swatch)) {
			min-width: 44px;
			height: 44px;
		}
	}

	@media (max-width: 560px) {
		:where(.controls) :global(:is(.tool, .swatch)) {
			font-size: var(--text-xs);
		}
	}
</style>
