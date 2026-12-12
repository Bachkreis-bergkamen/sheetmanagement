<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { OpenTools } from '#lib/practice/open-tools.svelte.ts';
	import { PANEL, type Dock } from '#lib/practice/score-layout.ts';
	import { nudged, type Spot, type ToolSpots } from '#lib/practice/tool-spots.svelte.ts';
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	/**
	 * The practice viewer's tools panel (PracticeScore): docked beside, below or above the page
	 * where dockFor finds room, or where the player moved it by its grip (ToolSpots). Rendered
	 * once, so a running metronome or drone carries on when the panel moves, folds or closes.
	 */
	let {
		tools,
		panel,
		popOut,
		toolbox,
		placed,
		dock,
		area,
		areaWidth,
		areaHeight,
		width = $bindable(0),
		height = $bindable(0)
	}: {
		tools: { value: string; label: string }[];
		panel?: Snippet<[tool: string]>;
		popOut?: () => boolean;
		toolbox: OpenTools;
		placed: ToolSpots;
		/** Where dockFor puts the panel. */
		dock: Dock;
		/** The page's area, which a moved panel's spot is measured in. */
		area: HTMLElement | undefined;
		areaWidth: number;
		areaHeight: number;
		width?: number;
		height?: number;
	} = $props();

	let box = $state<HTMLDivElement>();
	const spot = $derived(placed.spot);

	/** Where the panel is now, docked or moved, in the area's coordinates. */
	function spotNow(): Spot {
		if (spot) return spot;
		const own = box!.getBoundingClientRect();
		const around = area!.getBoundingClientRect();
		return { x: own.left - around.left, y: own.top - around.top };
	}

	let drag: { id: number; from: Spot; startX: number; startY: number; moved: boolean } | null = null;
	let lastTap = 0;
	function grab(event: PointerEvent) {
		if (event.button !== 0 || !box || !area) return;
		drag = { id: event.pointerId, from: spotNow(), startX: event.clientX, startY: event.clientY, moved: false };
		try {
			(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		} catch {
			// The pointer is gone already; the move still follows it while it's over the grip.
		}
		event.preventDefault();
	}
	function pull(event: PointerEvent) {
		if (drag?.id !== event.pointerId) return;
		const dx = event.clientX - drag.startX;
		const dy = event.clientY - drag.startY;
		if (!drag.moved && Math.hypot(dx, dy) < 4) return;
		drag.moved = true;
		placed.place({ x: drag.from.x + dx, y: drag.from.y + dy }, false);
	}
	function drop(event: PointerEvent) {
		if (drag?.id !== event.pointerId) return;
		const moved = drag.moved;
		drag = null;
		if (moved) return placed.place(placed.snap(spot ?? spotNow()), true);
		// A double tap, also by finger, where dblclick doesn't come: back to automatic.
		if (event.timeStamp - lastTap < 350) placed.place(null, true);
		lastTap = event.timeStamp;
	}
	function nudge(event: KeyboardEvent) {
		const to = nudged(spotNow(), event.key, event.shiftKey);
		if (to === undefined) return;
		placed.place(to, true);
		// Not a page turn, and not leaving full screen.
		event.preventDefault();
		event.stopPropagation();
	}
</script>

{#if panel && toolbox.opened.length}
	<div
		class="dock {spot ? 'free' : dock.place}"
		class:folded={spot && placed.folded}
		hidden={!toolbox.active}
		bind:this={box}
		bind:offsetWidth={width}
		bind:offsetHeight={height}
		style:top={spot ? `${spot.y}px` : dock.top}
		style:left={spot ? `${spot.x}px` : dock.left}
		style:width={spot ? (placed.folded ? undefined : `${Math.min(PANEL + 40, areaWidth)}px`) : dock.width}
		style:max-height={spot ? `${areaHeight}px` : dock.height}
	>
		<div class="handle">
			<button
				type="button"
				class="grip"
				aria-label={t.practice.viewer.moveTools}
				onpointerdown={grab}
				onpointermove={pull}
				onpointerup={drop}
				onpointercancel={() => (drag = null)}
				onkeydown={nudge}><Icon name="grip" size={18} /></button>
			{#if spot && placed.folded}
				<button type="button" class="pill" onclick={() => (placed.folded = false)} aria-expanded="false">{tools.find((each) => each.value === toolbox.active)?.label}</button>
			{:else if spot}
				<button type="button" class="icon" onclick={() => (placed.folded = true)} aria-expanded="true" aria-label={t.practice.viewer.fold} title={t.practice.viewer.fold}><Icon name="minus" size={16} /></button>
				<button type="button" class="icon" onclick={() => placed.place(null, true)} aria-label={t.practice.viewer.autoPlace} title={t.practice.viewer.autoPlace}><Icon name="refresh" size={16} /></button>
			{/if}
			{#if popOut && !(spot && placed.folded)}
				<button type="button" class="icon" onclick={() => popOut() && toolbox.close()} aria-label={t.practice.viewer.popOut} title={t.practice.viewer.popOut}><Icon name="external" size={16} /></button>
			{/if}
			{#if !(spot && placed.folded)}
				<button type="button" class="close" onclick={() => toolbox.close()} aria-label={t.practice.viewer.closeTools}>×</button>
			{/if}
		</div>
		<div class="panels" hidden={!!spot && placed.folded}>
			{#each toolbox.opened as tool (tool)}
				<div class="tool-panel" hidden={toolbox.active !== tool}>{@render panel(tool)}</div>
			{/each}
		</div>
	</div>
{/if}

<style>
	.dock {
		position: absolute;
		z-index: 3;
		overflow-y: auto;
		padding: var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
		box-shadow: var(--shadow);
		container-type: inline-size;
		overscroll-behavior: contain;
	}

	.dock[hidden],
	.tool-panel[hidden] {
		display: none;
	}

	/* No room beside or below: above the page, which keeps its size and moves down. */
	.dock.above {
		position: static;
		order: -1;
		max-width: 720px;
		margin-bottom: var(--space-2);
	}

	/* In full screen the page keeps most of the height: the tools scroll in what's left. */
	:global(.full) .dock.above {
		flex: none;
		max-height: 45%;
		margin: var(--space-2) var(--space-2) 0;
	}

	/* The grip, the moved panel's own buttons and the close button, staying in view while it scrolls. */
	.handle {
		position: sticky;
		top: calc(-1 * var(--space-3));
		z-index: 1;
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) var(--space-2);
		background: var(--surface);
	}

	.grip {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border: 0;
		border-radius: var(--radius-s, 6px);
		background: none;
		color: var(--text-muted);
		font-size: var(--text-lg);
		line-height: 1;
		cursor: grab;
		/* The finger moves the panel, not the page. */
		touch-action: none;
	}

	.grip:active {
		cursor: grabbing;
	}

	.icon {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}

	.pill {
		min-height: 30px;
		padding: 0 var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: 999px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
	}

	.panels[hidden] {
		display: none;
	}

	/* Moved by the player: over the page, where they put it. */
	.dock.free {
		z-index: 4;
	}

	.dock.folded {
		/* Sized by its pill, which a size container wouldn't be. */
		container-type: normal;
		overflow: visible;
		padding: var(--space-2) var(--space-3);
	}

	.dock.folded .handle {
		margin: 0;
	}

	.close {
		flex: none;
		width: 30px;
		height: 30px;
		margin-left: auto;
		border: 0;
		border-radius: 50%;
		background: color-mix(in oklab, var(--text) 8%, transparent);
		color: var(--text-muted);
		font-size: var(--text-lg);
		line-height: 1;
		cursor: pointer;
	}

	/* Touch: every control a finger's width. */
	@media (pointer: coarse) {
		.grip,
		.icon,
		.close {
			width: 44px;
			height: 44px;
		}

		.pill {
			min-height: 44px;
		}
	}

	/* A phone: the tools from the bottom of the screen, under the thumb; the page above gets
	   smaller for them (PracticeScore's --sheet), so nothing lies over the music (#235). */
	@media (max-width: 560px) {
		:global(.score:not(.full)) .dock.above {
			position: fixed;
			right: 0;
			bottom: 0;
			left: 0;
			z-index: 20;
			max-width: none;
			max-height: 55dvh;
			margin: 0;
			padding-bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
			border-width: 1px 0 0;
			border-radius: var(--radius-m) var(--radius-m) 0 0;
		}
	}
</style>
