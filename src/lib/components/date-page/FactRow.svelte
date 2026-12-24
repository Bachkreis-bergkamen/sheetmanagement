<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon, { type IconName } from '../Icon.svelte';

	/**
	 * One fact with its icon: a link when there's somewhere to go. Inside, `<strong>` is the fact,
	 * `.over` the small line above it and a `<span>` what else there is to say.
	 */
	let {
		icon,
		accent = false,
		top = false,
		href,
		external,
		children
	}: {
		icon: IconName;
		accent?: boolean;
		/** For a longer text: the icon stays by its first line. */
		top?: boolean;
		href?: string;
		/** The link leaves the app; this says where to ("Karte"). */
		external?: string;
		children: Snippet;
	} = $props();
</script>

<svelte:element
	this={href ? 'a' : 'div'}
	class="fact"
	class:top
	{href}
	target={href && external ? '_blank' : undefined}
	rel={href && external ? 'noopener noreferrer' : undefined}
>
	<span class="icon" class:accent><Icon name={icon} size={18} /></span>
	<span class="body">{@render children()}</span>
	{#if href}
		<span class="trail">{#if external}{external}<Icon name="external" size={14} />{:else}<Icon name="chevron" size={16} />{/if}</span>
	{/if}
</svelte:element>

<style>
	.fact {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 60px;
		padding: var(--space-3) var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	a.fact:hover {
		background: var(--surface-2);
	}

	.icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.icon.accent {
		background: var(--accent-soft);
		color: var(--accent);
	}

	.body {
		display: grid;
		flex: 1;
		min-width: 0;
		line-height: 1.35;
	}

	.body :global(strong) {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.body :global(span) {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.body :global(.over) {
		font-size: var(--text-2xs);
		font-weight: 650;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.fact.top {
		align-items: flex-start;
	}

	.body :global(.description) {
		margin-top: 2px;
		white-space: pre-line;
		overflow-wrap: anywhere;
		color: var(--text);
		font-size: var(--text-md);
	}

	.trail {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	a.fact:hover .trail {
		color: var(--accent);
	}

	.body :global(a) {
		color: inherit;
		text-decoration: underline;
		text-decoration-color: var(--border);
		text-underline-offset: 3px;
	}
</style>
