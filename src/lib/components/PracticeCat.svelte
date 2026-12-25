<script lang="ts">
	import { onDestroy } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { meowAt, playMeow } from '#lib/practice/meow.ts';

	/**
	 * The cat at the practice tree (#664): asleep until the member has practised today, then awake;
	 * tapped, it meows. Its parent places it, over the grass beside the trunk.
	 */
	let { awake }: { awake: boolean } = $props();

	let taps = $state(0);
	let said = $state('');
	let quiet: ReturnType<typeof setTimeout> | undefined;
	function tap() {
		clearTimeout(quiet);
		if (awake) {
			const meow = meowAt(taps++);
			said = t.practiceCat.says[meow.line];
			playMeow(meow);
		} else said = t.practiceCat.sleepy;
		quiet = setTimeout(() => (said = ''), 2600);
	}
	onDestroy(() => clearTimeout(quiet));
</script>

<span class="cat" class:awake>
	<button type="button" onclick={tap} aria-label={awake ? t.practiceCat.awake : t.practiceCat.asleep}>
		<svg viewBox="0 0 48 40" aria-hidden="true">
			{#if awake}
				<path class="tail" d="M12 34 C2 34 3 22 9 19" />
				<path class="fur" d="M12 37 C10 26 16 19 24 19 C33 19 38 27 36 37Z" />
				<path class="fur" d="M20 14 L19 4 L26 8 L31 8 L38 4 L37 14 C38 22 33 25 28.5 25 C24 25 19 22 20 14Z" />
				<ellipse class="eye" cx="25" cy="14.5" rx="1.9" ry="2.4" /><ellipse class="eye" cx="32" cy="14.5" rx="1.9" ry="2.4" />
				<path class="nose" d="M27.5 18.5 h2 l-1 1.3Z" />
				<path class="line" d="M22 18.5 l-6 -1 M22 20 l-6 1 M35 18.5 l6 -1 M35 20 l6 1" />
			{:else}
				<path class="fur breath" d="M5 37 C3 25 15 20 26 21 C39 22 45 29 43 37Z" />
				<path class="fur" d="M27 27 L26 19 L32 22 L37 22 L42 19 L42 28 C43 34 38 37 34 37 C30 37 26 34 27 27Z" />
				<path class="line shut" d="M29.5 28.5 q1.7 1.6 3.4 0 M36 28.5 q1.7 1.6 3.4 0" />
				<path class="tail" d="M6 35 C12 39 20 38 25 36" />
			{/if}
		</svg>
	</button>
	<span class="bubble" class:shown={!!said} role="status">{said}</span>
</span>

<style>
	.cat {
		position: relative;
		display: inline-block;
		--fur: oklch(from var(--warn) calc(l + 0.08) c h);
	}

	button {
		display: grid;
		place-items: end center;
		width: 48px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: var(--radius-control);
		background: none;
		cursor: pointer;
	}

	svg {
		width: 44px;
		height: auto;
		overflow: visible;
	}

	.fur {
		fill: var(--fur);
		stroke: var(--surface);
		stroke-width: 1;
	}

	.tail {
		fill: none;
		stroke: var(--fur);
		stroke-width: 4;
		stroke-linecap: round;
		transform-origin: 12px 34px;
	}

	.eye,
	.nose {
		fill: var(--brand-ink);
	}

	.line {
		fill: none;
		stroke: var(--brand-ink);
		stroke-width: 0.8;
		stroke-linecap: round;
	}

	.shut {
		stroke-width: 1.2;
	}

	.bubble {
		position: absolute;
		/* To the right, so it isn't cut off beside a tree at the card's edge; its parent may turn it round. */
		left: var(--bubble-left, 0);
		right: var(--bubble-right, auto);
		bottom: 100%;
		width: max-content;
		max-width: 200px;
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
		background: var(--surface);
		color: var(--text);
		font-size: var(--text-xs);
		font-weight: 600;
		pointer-events: none;
	}

	.bubble:not(.shown) {
		visibility: hidden;
	}

	@media (prefers-reduced-motion: no-preference) {
		.awake .tail {
			animation: sway 2.8s ease-in-out infinite alternate;
		}

		.breath {
			transform-origin: 24px 37px;
			animation: breathe 3.6s ease-in-out infinite alternate;
		}
	}

	@keyframes sway {
		to {
			transform: rotate(14deg);
		}
	}

	@keyframes breathe {
		to {
			transform: scaleY(1.05);
		}
	}
</style>
