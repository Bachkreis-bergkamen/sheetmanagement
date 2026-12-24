<script lang="ts">
	/** How far along, as a thin bar; the number is always said in words beside it. */
	let { share }: { /** 0 to 1. */ share: number } = $props();
</script>

<div class="meter" aria-hidden="true"><span style:width="{share * 100}%"></span></div>

<style>
	.meter {
		height: 6px;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		overflow: hidden;
	}

	.meter span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--ok);
	}
</style>
