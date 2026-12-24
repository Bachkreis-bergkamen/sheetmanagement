<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';

	/**
	 * A round, with a button for full screen (it needs the tap): the browser's where it has one, else
	 * the round covers the window. Ends with the round, by the button, Escape or the browser.
	 * On a phone stand nothing else is on the screen.
	 */
	let { children }: { children: Snippet } = $props();

	const tx = t.drills;
	let roundBox = $state<HTMLDivElement>();
	let roundFull = $state(false);
	async function enterRoundFull() {
		roundFull = true;
		try {
			const element = roundBox as (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }) | undefined;
			await (element?.requestFullscreen?.() ?? element?.webkitRequestFullscreen?.());
		} catch {
			// No full screen API (iPhone): the round covers the window instead.
		}
	}
	function leaveRoundFull() {
		roundFull = false;
		if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
	}
	$effect(() => {
		const changed = () => {
			if (!document.fullscreenElement && roundFull) roundFull = false;
		};
		document.addEventListener('fullscreenchange', changed);
		return () => document.removeEventListener('fullscreenchange', changed);
	});
	// Ends with the round.
	$effect(() => leaveRoundFull);
</script>

<div class="round" class:full={roundFull} bind:this={roundBox}>
	<div class="round-bar">
		<button type="button" class="btn ghost small" aria-pressed={roundFull} onclick={() => (roundFull ? leaveRoundFull() : enterRoundFull())}>
			<Icon name={roundFull ? 'x' : 'monitor'} size={16} />{roundFull ? tx.daily.exitFullscreen : tx.daily.fullscreen}
		</button>
	</div>
	{@render children()}
</div>

<style>
	/* A round: the full screen button above it, out of the exercise's way. */
	.round-bar {
		display: flex;
		justify-content: flex-end;
		margin-bottom: var(--space-2);
	}

	/* Full screen: the round alone, on the page's own background, scrolling if it must. */
	.round.full {
		position: fixed;
		inset: 0;
		z-index: 1000;
		overflow-y: auto;
		padding: max(var(--space-3), env(safe-area-inset-top)) max(var(--space-4), env(safe-area-inset-right)) max(var(--space-4), env(safe-area-inset-bottom))
			max(var(--space-4), env(safe-area-inset-left));
		background: var(--bg);
		overscroll-behavior: contain;
	}

	.round.full > :global(*) {
		max-width: 64rem;
		margin-inline: auto;
	}
</style>
