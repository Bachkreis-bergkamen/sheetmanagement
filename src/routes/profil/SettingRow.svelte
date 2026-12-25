<script lang="ts">
	import Icon, { type IconName } from '#lib/components/Icon.svelte';

	/** One area of the profile: the whole row opens it and says how it stands now. */
	let {
		href,
		icon,
		title,
		state = '',
		tour
	}: {
		href: string;
		icon: IconName;
		title: string;
		/** How it's set now, e.g. "Geige II · EO". */
		state?: string;
		/** What the tour calls this row (lib/tour/tour.ts). */
		tour?: string;
	} = $props();
</script>

<li>
	<a {href} data-tour={tour}>
		<span class="icon" aria-hidden="true"><Icon name={icon} size={18} /></span>
		<span class="text">{title}<small>{state}</small></span>
		<Icon name="chevron" size={16} />
	</a>
</li>

<style>
	a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 60px;
		padding: var(--space-2) var(--space-4);
		color: inherit;
		text-decoration: none;
		transition: background var(--fast) var(--ease);
	}

	a:hover {
		background: var(--surface-2);
	}

	a > :global(svg) {
		flex: none;
		color: var(--text-muted);
	}

	.icon {
		display: grid;
		flex: none;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: var(--radius-control);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.text {
		display: grid;
		flex: 1;
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	/* Kept while the browser finds it out, so the rows don't jump. */
	small {
		min-height: 1.4em;
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	small:empty {
		display: none;
	}
</style>
