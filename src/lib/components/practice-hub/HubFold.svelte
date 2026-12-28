<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon, { type IconName } from '../Icon.svelte';

	/** One line of the Übebereich's list: what it is and one short fact; a tap folds it open in place. */
	let {
		icon,
		title,
		hint,
		id,
		open = $bindable(false),
		children
	}: { icon: IconName; title: string; hint?: string; id?: string; open?: boolean; children: Snippet } = $props();
</script>

<li>
	<details class="ui-disclosure" {id} bind:open>
		<summary>
			<span class="icon" aria-hidden="true"><Icon name={icon} size={18} /></span>
			<span class="text"><strong>{title}</strong>{#if hint}<small>{hint}</small>{/if}</span>
		</summary>
		<div class="body">{@render children()}</div>
	</details>
</li>

<style>
	details {
		scroll-margin-top: calc(var(--header-height) + var(--space-4));
	}

	details > summary {
		gap: var(--space-3);
		min-height: 60px;
		padding: var(--space-2) var(--space-4);
	}

	summary:hover {
		background: var(--surface-2);
	}

	.icon {
		display: grid;
		flex: none;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: var(--radius-s);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.text {
		display: grid;
		min-width: 0;
	}

	strong {
		font-weight: 600;
	}

	small {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.body {
		padding: var(--space-2) var(--space-4) var(--space-5);
	}
</style>
