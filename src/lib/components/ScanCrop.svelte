<script lang="ts">
	import { onMount } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { planPages, suggestFix } from '#lib/music/scan-fix.ts';
	import { contentBox, inkWithin, lookAt, MAX_HAND_ANGLE, type Box, type Turn } from '#lib/music/scan-look.ts';
	import { drawPlan, type ScannedPage } from '#lib/music/scan-reader.ts';
	import { renderPage, type OpenScore } from '#lib/music/score-reader.ts';

	/**
	 * Cuts one page of a scan by hand (#455), for pages the app can't help by itself: a frame to
	 * drag around the music, and the angle beside it, by hand or measured again inside the frame.
	 */
	interface Choice {
		turn: Turn;
		angle: number;
		/** Null for the whole page. */
		crop: Box | null;
	}
	let { score, number, page, start, onapply, onclose }: { score: OpenScore; number: number; page: ScannedPage; start: Choice; onapply: (choice: Choice) => void; onclose: () => void } = $props();

	const s = t.scanFix;
	const WIDTH = 1400;
	const WHOLE: Box = { left: 0, top: 0, right: 1, bottom: 1 };
	/** Smaller than this part of the page the frame can't get. */
	const LEAST = 0.05;
	/** One press of an arrow key. */
	const STEP = 0.005;
	const SIDES = ['left', 'top', 'right', 'bottom'] as const;
	type Side = (typeof SIDES)[number];
	const CORNERS: [Side, Side][] = [['left', 'top'], ['right', 'top'], ['left', 'bottom'], ['right', 'bottom']];

	let dialog: HTMLDialogElement;
	let stage = $state<HTMLElement>();
	// svelte-ignore state_referenced_locally
	let { turn, angle } = $state({ turn: start.turn, angle: start.angle });
	// svelte-ignore state_referenced_locally
	let box = $state<Box>({ ...(start.crop ?? WHOLE) });
	/** The page large; until it is drawn, the small picture stands in. */
	let picture = $state.raw<HTMLCanvasElement>();
	let said = $state('');

	const plan = $derived(planPages([page.size], [{ turn, angle }], false)[0]);

	onMount(() => {
		dialog.showModal();
		const large = document.createElement('canvas');
		renderPage(score, number, large, WIDTH / (window.devicePixelRatio || 1)).then(
			() => (picture = large),
			(error) => console.error('Showing a page failed:', error)
		);
		return () => {
			// iOS counts every canvas against a small budget until it is empty.
			large.width = large.height = 0;
		};
	});

	const between = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

	function put(side: Side, to: number) {
		if (side === 'left') box.left = between(to, 0, box.right - LEAST);
		else if (side === 'right') box.right = between(to, box.left + LEAST, 1);
		else if (side === 'top') box.top = between(to, 0, box.bottom - LEAST);
		else box.bottom = between(to, box.top + LEAST, 1);
	}

	/** Moves these sides with the finger or mouse; all four move the frame as it is. */
	function drag(event: PointerEvent, sides: readonly Side[]) {
		if (event.button !== 0 || !stage) return;
		event.preventDefault();
		event.stopPropagation();
		const handle = event.currentTarget as HTMLElement;
		handle.setPointerCapture(event.pointerId);
		const { width, height } = stage.getBoundingClientRect();
		const [fromX, fromY, from] = [event.clientX, event.clientY, { ...box }];
		const move = (now: PointerEvent) => {
			let [x, y] = [(now.clientX - fromX) / width, (now.clientY - fromY) / height];
			if (sides.length === 4) {
				[x, y] = [between(x, -from.left, 1 - from.right), between(y, -from.top, 1 - from.bottom)];
				box = { left: from.left + x, right: from.right + x, top: from.top + y, bottom: from.bottom + y };
			} else for (const side of sides) put(side, from[side] + (side === 'left' || side === 'right' ? x : y));
		};
		const done = new AbortController();
		handle.addEventListener('pointermove', move, { signal: done.signal });
		for (const end of ['pointerup', 'pointercancel']) handle.addEventListener(end, () => done.abort(), { signal: done.signal });
	}

	function keys(event: KeyboardEvent, side: Side) {
		const step = { ArrowLeft: -STEP, ArrowUp: -STEP, ArrowRight: STEP, ArrowDown: STEP }[event.key];
		if (!step) return;
		event.preventDefault();
		put(side, box[side] + step * (event.shiftKey ? 10 : 1));
	}

	const isWhole = $derived(SIDES.every((side) => Math.abs(box[side] - WHOLE[side]) < STEP / 2));

	function toMusic() {
		// Within the frame, if there is one: what was cut away already isn't music.
		const found = contentBox(isWhole ? page.ink : inkWithin(page.ink, turn, angle, box), turn, angle);
		if (!found) return;
		const edge = 0.015;
		box = { left: Math.max(0, found.left - edge), top: Math.max(0, found.top - edge), right: Math.min(1, found.right + edge), bottom: Math.min(1, found.bottom + edge) };
	}

	function level() {
		const look = lookAt(inkWithin(page.ink, turn, angle, box));
		if (!look.staves) return void (said = s.cropNoStaves);
		const found = suggestFix(look);
		// The frame was drawn on the page as it lay; turned over, it would frame something else.
		if (found.turn !== turn) box = { ...WHOLE };
		({ turn, angle } = found);
		said = s.cropLevelled(s.degrees(angle));
	}
</script>

<dialog bind:this={dialog} aria-labelledby="scan-crop-title" {onclose}>
	<div>
		<h2 id="scan-crop-title">{s.cropPage(number)}</h2>
		<p class="muted">{s.cropLead}</p>
	</div>
	<div class="room">
		<div class="stage" bind:this={stage}>
			<canvas aria-hidden="true" {@attach (canvas) => drawPlan(canvas, picture ?? page.picture, page.size, plan)}></canvas>
			<!-- Moving the whole frame is a convenience; its sides do the same with the keyboard. -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="frame" role="group" aria-label={s.cropFrame} style:left="{box.left * 100}%" style:top="{box.top * 100}%" style:width="{(box.right - box.left) * 100}%" style:height="{(box.bottom - box.top) * 100}%" onpointerdown={(event) => drag(event, SIDES)}>
				{#each SIDES as side (side)}
					<div
						class="side {side}"
						role="slider"
						tabindex="0"
						aria-label={s.cropSide[side]}
						aria-orientation={side === 'left' || side === 'right' ? 'horizontal' : 'vertical'}
						aria-valuemin="0"
						aria-valuemax="100"
						aria-valuenow={Math.round(box[side] * 100)}
						aria-valuetext={s.cropPercent(box[side])}
						onpointerdown={(event) => drag(event, [side])}
						onkeydown={(event) => keys(event, side)}
					></div>
				{/each}
				{#each CORNERS as corner (corner.join())}
					<div class="corner {corner.join(' ')}" aria-hidden="true" onpointerdown={(event) => drag(event, corner)}></div>
				{/each}
			</div>
		</div>
	</div>
	<div class="tools">
		<label class="angle">
			<span class="sr-only">{s.angle(number)}</span>
			<input type="range" min={-MAX_HAND_ANGLE} max={MAX_HAND_ANGLE} step="0.05" bind:value={angle} aria-valuetext={s.degrees(angle)} />
			<output>{s.degrees(angle)}</output>
		</label>
		<div class="row">
			<button class="btn ghost small" type="button" onclick={toMusic}>{s.cropToMusic}</button>
			<button class="btn ghost small" type="button" onclick={level}>{s.cropLevel}</button>
			<button class="btn ghost small" type="button" disabled={isWhole} onclick={() => (box = { ...WHOLE })}>{s.cropNothing}</button>
		</div>
		<p class="muted small" role="status">{said}</p>
		<div class="row">
			<button class="btn primary" type="button" onclick={() => onapply({ turn, angle, crop: isWhole ? null : $state.snapshot(box) })}>{s.apply}</button>
			<button class="btn ghost" type="button" onclick={() => dialog.close()}>{s.cancel}</button>
		</div>
	</div>
</dialog>

<style>
	dialog {
		width: min(56rem, calc(100vw - 1rem));
		max-width: none;
		height: calc(100dvh - 1rem);
		max-height: none;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		padding: var(--space-3);
		color: inherit;
		background: var(--surface);
	}
	dialog[open] {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		gap: var(--space-3);
	}
	h2,
	p {
		margin: 0;
	}
	h2 {
		font-size: var(--text-lg);
	}
	/* The page always whole, so that every side of the frame can be reached without scrolling. */
	.room {
		container-type: size;
		display: grid;
		place-items: center;
		min-height: 0;
	}
	.stage {
		position: relative;
		overflow: hidden;
		border-radius: var(--radius-hair);
	}
	canvas {
		display: block;
		max-width: 100cqw;
		max-height: 100cqh;
		background: white;
	}
	.frame {
		position: absolute;
		box-sizing: border-box;
		border: 2px solid var(--accent);
		box-shadow: 0 0 0 100vmax color-mix(in oklab, black 45%, transparent);
		cursor: move;
		touch-action: none;
	}
	.side,
	.corner {
		position: absolute;
		touch-action: none;
	}
	.side {
		--grip: 1.75rem;
	}
	.side.left,
	.side.right {
		top: 0;
		bottom: 0;
		width: var(--grip);
		cursor: ew-resize;
	}
	.side.top,
	.side.bottom {
		left: 0;
		right: 0;
		height: var(--grip);
		cursor: ns-resize;
	}
	/* Inside the frame, which may reach to the page's edge, where nothing outside can be touched. */
	.left {
		left: 0;
	}
	.right {
		right: 0;
	}
	.top {
		top: 0;
	}
	.bottom {
		bottom: 0;
	}
	.side:focus-visible {
		outline: 3px solid var(--accent);
		outline-offset: -3px;
	}
	.corner {
		width: 2.75rem;
		height: 2.75rem;
	}
	/* Only an angle, so that nothing under it is hidden. */
	.corner::after {
		content: '';
		position: absolute;
		width: 1.25rem;
		height: 1.25rem;
		border: 0 solid var(--accent);
	}
	.corner.left::after {
		left: -2px;
		border-left-width: 6px;
	}
	.corner.right::after {
		right: -2px;
		border-right-width: 6px;
	}
	.corner.top::after {
		top: -2px;
		border-top-width: 6px;
	}
	.corner.bottom::after {
		bottom: -2px;
		border-bottom-width: 6px;
	}
	.corner.left.top,
	.corner.right.bottom {
		cursor: nwse-resize;
	}
	.corner.right.top,
	.corner.left.bottom {
		cursor: nesw-resize;
	}
	.tools {
		display: grid;
		gap: var(--space-2);
	}
	.angle,
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.row {
		flex-wrap: wrap;
	}
	.angle input {
		flex: 1;
		min-width: 0;
	}
	output {
		min-width: 3.5rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.small {
		font-size: var(--text-xs);
	}
	.row + .small:empty {
		display: none;
	}
</style>
