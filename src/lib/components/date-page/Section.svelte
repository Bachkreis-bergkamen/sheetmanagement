<script lang="ts">
	import type { Snippet } from 'svelte';

	/** One part of a date's page under its small heading, with the quiet actions that belong to it. */
	let { title, id, actions, children }: { title: string; id?: string; actions?: Snippet; children: Snippet } = $props();
</script>

<section {id}>
	{#if actions}
		<div class="head">
			<h2 class="ui-label">{title}</h2>
			<div class="ui-actions">{@render actions()}</div>
		</div>
	{:else}
		<h2 class="ui-label">{title}</h2>
	{/if}
	{@render children()}
</section>

<style>
	section {
		margin-bottom: var(--space-6);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0 var(--space-3);
	}

	.head .ui-actions {
		margin-bottom: var(--space-2);
	}
</style>
