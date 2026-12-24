<script lang="ts">
	/** The microphone's dot: on a button that turns it on, or red and pulsing while it listens. */
	let { live = false }: { live?: boolean } = $props();
</script>

<span class="mic" class:live aria-hidden="true"></span>

<style>
	.mic {
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: var(--space-2);
		border-radius: 50%;
		background: currentColor;
		opacity: 0.6;
	}

	.mic.live {
		margin-right: 0;
		background: var(--danger);
		opacity: 1;
		animation: live 1.4s ease-in-out infinite;
	}

	@keyframes live {
		50% {
			opacity: 0.35;
		}
	}
</style>
