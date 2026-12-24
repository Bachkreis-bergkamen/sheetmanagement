<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import type { Program } from './types.ts';

	/** For planners: what's done and what's still open for a concert, worked out from the data. */
	let { check, open }: { check: NonNullable<Program['check']>; open: number } = $props();
</script>

<details class="check" open={open > 0}>
	<summary>
		<span class="check-icon" class:done={!open}><Icon name={open ? 'list' : 'check'} size={18} /></span>
		<span class="check-title">
			<strong>{t.check.title}</strong>
			<span>{open ? t.check.open(open) : t.check.allDone}</span>
		</span>
	</summary>
	<ul>
		{#each check as item (item.key)}
			<li class:ok={item.ok}>
				<Icon name={item.ok ? 'check' : 'alert'} size={16} />
				{#if item.href && !item.ok}
					<a href={item.href}>{item.text}</a>
				{:else}
					<span>{item.text}</span>
				{/if}
			</li>
		{/each}
	</ul>
</details>

<style>
	.check {
		margin-bottom: var(--space-6);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		box-shadow: var(--shadow);
	}

	.check summary {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		cursor: pointer;
		list-style: none;
	}

	.check summary::-webkit-details-marker {
		display: none;
	}

	.check-icon {
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: var(--radius-control);
		background: color-mix(in oklab, var(--warn) 14%, transparent);
		color: var(--warn);
	}

	.check-icon.done {
		background: color-mix(in oklab, var(--ok) 14%, transparent);
		color: var(--ok);
	}

	.check-title {
		display: grid;
		line-height: 1.35;
	}

	.check-title span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.check ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0 var(--space-4) var(--space-4) calc(34px + var(--space-3) + var(--space-4));
		list-style: none;
	}

	.check li {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		font-size: var(--text-md);
	}

	.check li :global(svg) {
		flex: none;
		margin-top: 3px;
		color: var(--warn);
	}

	.check li.ok {
		color: var(--text-muted);
	}

	.check li.ok :global(svg) {
		color: var(--ok);
	}

	.check a {
		color: var(--accent);
		font-weight: 600;
	}

	@media (max-width: 480px) {
		.check ul {
			padding-left: var(--space-4);
		}
	}
</style>
