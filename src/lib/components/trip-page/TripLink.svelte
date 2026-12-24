<script lang="ts">
	import Icon, { type IconName } from '../Icon.svelte';

	/**
	 * One thing to open from a trip's page: the plan, a list, the costs. With `done` a bar shows how
	 * far it is (0 to 1); `todo` colours the icon while something is left to do.
	 */
	let { href, icon, title, text, done = null, todo = false }: { href: string; icon: IconName; title: string; text: string; done?: number | null; todo?: boolean } = $props();
</script>

<li>
	<a {href}>
		<span class="tile" class:todo><Icon name={icon} size={20} /></span>
		<span class="body">
			<strong>{title}</strong>
			{#if done !== null}
				<span class="progress">
					<span class="bar" aria-hidden="true"><span class:full={done === 1} style:width="{done * 100}%"></span></span>
					<span class="muted">{text}</span>
				</span>
			{:else}
				<span class="muted">{text}</span>
			{/if}
		</span>
		<Icon name="chevron" size={16} />
	</a>
</li>

<style>
	li:not(:first-child) {
		border-top: 1px solid var(--hairline);
	}

	a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 64px;
		padding: var(--space-3) var(--space-4);
		color: inherit;
		transition: background var(--fast) var(--ease);
	}

	a:hover {
		background: var(--surface-2);
	}

	a > :global(svg:last-child) {
		flex: none;
		color: var(--text-muted);
	}

	.body {
		display: grid;
		flex: 1;
		gap: 2px;
		min-width: 0;
	}

	.tile {
		display: grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: 40px;
		border-radius: var(--radius-control);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.tile.todo {
		background: color-mix(in oklab, var(--warn) 15%, transparent);
		color: var(--warn);
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.progress {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.bar {
		flex: none;
		width: 64px;
		height: 6px;
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
	}

	.bar > span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
		transition: width 0.4s var(--ease);
	}

	.bar > span.full {
		background: var(--ok);
	}
</style>
