<script lang="ts">
	import type { Snippet } from 'svelte';
	import Avatar from '../Avatar.svelte';

	/** One person in a list on a trip's page: name, what there is to say, and the buttons at the end. `out`: called off, so quieter. */
	let { name, out = false, tag, children, actions }: { name: string; out?: boolean; tag?: Snippet; children: Snippet; actions?: Snippet } = $props();
</script>

<li class:out>
	<Avatar {name} size={36} />
	<span class="who">
		<span class="name">{name}{@render tag?.()}</span>
		{@render children()}
	</span>
	{#if actions}<span class="row-actions">{@render actions()}</span>{/if}
</li>

<style>
	li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) 0;
	}

	li:not(:first-child) {
		border-top: 1px solid var(--hairline);
	}

	.out :global(.avatar) {
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.who {
		display: grid;
		flex: 1;
		gap: 1px;
		min-width: 0;
	}

	.name {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-weight: 600;
	}

	.out .name {
		color: var(--text-muted);
	}

	.row-actions {
		display: flex;
		flex: none;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
</style>
