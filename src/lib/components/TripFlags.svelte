<script lang="ts">
	/** The flags of the countries a trip goes to, small like stickers on a suitcase; their names are there to hear and to hover. */
	let { flags, width = 40 }: { flags: { code: string; name: string; src: string }[]; width?: number } = $props();
</script>

{#if flags.length}
	<span class="flags" style:--flag="{width}px">
		{#each flags as flag (flag.code)}<img src={flag.src} alt={flag.name} title={flag.name} />{/each}
	</span>
{/if}

<style>
	.flags {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
	}

	/* Every flag keeps its own proportions; the white edge sets it off from any picture. */
	img {
		display: block;
		width: var(--flag);
		height: auto;
		border: 2px solid #fff;
		border-radius: var(--radius-hair);
		box-shadow: 0 1px 6px rgb(0 0 0 / 0.4);
	}
</style>
