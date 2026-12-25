<script lang="ts">
	import type { CardState } from '#lib/practice/drills/progression.ts';
	import type { Kind } from '#lib/practice/hub/hub.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import Meter from './Meter.svelte';

	/** A drill still locked (#626): one line with what's missing; a tap says what it is and how far along the member is. */
	let { kind, card }: { kind: Kind; card: CardState } = $props();

	const tx = t.drills;
	const missing = $derived(card.needs.filter((need) => need.have < need.count));
</script>

<li>
	<details>
		<summary>
			<Icon name="lock" size={16} />
			<span class="text">
				<strong>{tx.kinds[kind].title}</strong><span class="sr-only">, {tx.locked}:</span>
				<small>{tx.missing(missing)}</small>
			</span>
			<span class="arrow" aria-hidden="true"><Icon name="chevron" size={16} /></span>
		</summary>
		<div class="more">
			<p>{tx.kinds[kind].lead}</p>
			<ul>
				{#each card.needs as need (need.of)}
					<li>
						<span>{tx.need(need.of, need.count, need.have)}</span>
						<Meter share={need.have / need.count} />
					</li>
				{/each}
			</ul>
		</div>
	</details>
</li>

<style>
	summary {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 52px;
		padding: var(--space-2) var(--space-4);
		color: var(--text-muted);
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary:hover {
		background: var(--surface-2);
	}

	summary > :global(svg) {
		flex: none;
	}

	.text {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		align-items: baseline;
		min-width: 0;
	}

	small {
		font-size: var(--text-sm);
	}

	.arrow {
		display: grid;
		transform: rotate(90deg);
		transition: transform var(--fast) var(--ease);
	}

	details[open] .arrow {
		transform: rotate(-90deg);
	}

	.more {
		display: grid;
		gap: var(--space-3);
		padding: 0 var(--space-4) var(--space-4) calc(var(--space-4) + 16px + var(--space-3));
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.more ul {
		display: grid;
		gap: var(--space-2);
		max-width: 420px;
		padding: 0;
		list-style: none;
	}

	.more li {
		display: grid;
		gap: var(--space-1);
	}
</style>
