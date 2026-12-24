<script lang="ts">
	import type { ToolLink } from '#lib/events/date-page.ts';
	import Icon from '../Icon.svelte';

	/** What someone works with for this date, one tap each. */
	let { links }: { links: ToolLink[] } = $props();
</script>

<ul class="ui-list tools">
	{#each links as link (link.text)}
		<li>
			<a href={link.href}><Icon name={link.icon} size={18} /><span>{link.text}{#if link.note}<small>{link.note}</small>{/if}</span><Icon name="chevron" size={18} /></a>
		</li>
	{/each}
</ul>

<style>
	.tools a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 52px;
		padding: var(--space-2) var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	.tools a:hover {
		background: var(--surface-2);
	}

	.tools a > :global(svg:first-child) {
		color: var(--accent);
	}

	.tools a > :global(svg:last-child) {
		color: var(--text-muted);
	}

	.tools span {
		display: grid;
		flex: 1;
		font-weight: 600;
	}

	.tools small {
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 400;
	}
</style>
