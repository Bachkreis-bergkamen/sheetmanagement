<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { ConcertGaps } from '#lib/server/website-gaps.ts';
	import Icon from './Icon.svelte';

	/** What the website still lacks per concert ahead (#640), each gap a link to its field. */
	let { concerts }: { concerts: ConcertGaps[] } = $props();
	const names = t.concert.publish.gaps;
</script>

<ul class="ui-list">
	{#each concerts as concert (concert.id)}
		<li>
			<div class="what">
				<strong>{concert.title}</strong>
				<span>{concert.date}</span>
			</div>
			<ul class="gaps" aria-label={t.concert.publish.missing(concert.title)}>
				{#each concert.missing as { gap, href } (gap)}
					<li><a class="btn ghost small" {href}><Icon name={gap === 'publish' ? 'globe' : 'plus'} size={14} />{names[gap]}</a></li>
				{/each}
			</ul>
		</li>
	{/each}
</ul>

<style>
	.ui-list > li {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-4);
	}

	.what {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--space-3);
	}

	.what span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.gaps {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
