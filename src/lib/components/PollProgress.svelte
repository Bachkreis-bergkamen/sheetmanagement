<script lang="ts">
	/** How far along a poll is: a pill bar in the accent, green once complete. The text beside it says the same. */
	let { done, of }: { done: number; of: number } = $props();
</script>

<span class="progress" class:full={done === of} aria-hidden="true"><span style:width="{of ? (done / of) * 100 : 0}%"></span></span>

<style>
	.progress {
		display: block;
		height: 6px;
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
	}

	.progress span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
		transition: width 0.3s var(--ease);
	}

	.full span {
		background: var(--ok);
	}
</style>
