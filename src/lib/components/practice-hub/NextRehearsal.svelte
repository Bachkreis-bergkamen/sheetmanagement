<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';

	/** What the next rehearsal is about, on top of the Übebereich: a tap opens the member's own part. */
	interface Props {
		rehearsal: {
			day: string;
			when: string;
			planned: boolean;
			href: string;
			practise: string | null;
			pieces: { id: string; title: string; part: string | null; href: string; listed: boolean }[];
			more: number;
		};
	}
	let { rehearsal }: Props = $props();
	const tx = t.prepare;
</script>

<section class="ui-card next" aria-labelledby="next-rehearsal">
	<div>
		<h2 id="next-rehearsal">{tx.title(rehearsal.day)}</h2>
		<p class="ui-hint">{rehearsal.planned ? tx.planned(rehearsal.when) : tx.whole(rehearsal.when)}</p>
	</div>
	{#if rehearsal.practise}
		<p class="note"><span class="over"><Icon name="note" size={14} />{tx.practise}</span>{rehearsal.practise}</p>
	{/if}
	<ul>
		{#each rehearsal.pieces as piece (piece.id)}
			<li>
				<a href={piece.href}>
					<span class="icon"><Icon name={piece.part ? 'parts' : 'music'} size={18} /></span>
					<span class="body">
						<strong>{piece.title}</strong>
						<span class="ui-hint">{piece.part ?? tx.noPart}{#if piece.listed}{' · '}{tx.listed}{/if}</span>
					</span>
					<span class="chevron"><Icon name="chevron" size={16} /></span>
				</a>
			</li>
		{/each}
	</ul>
	{#if rehearsal.more}<a class="more" href={rehearsal.href}>{tx.more(rehearsal.more)}</a>{/if}
</section>

<style>
	.next {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
	}

	h2 {
		font-size: var(--text-lg);
	}

	/* A pencilled note, as on the start page. */
	.note {
		display: grid;
		gap: 4px;
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-m);
		background: var(--accent-soft);
		font-size: var(--text-md);
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	.over {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li + li {
		border-top: 1px solid var(--hairline);
	}

	li a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) 0;
		color: inherit;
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

	.body {
		display: grid;
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.chevron {
		display: grid;
		flex: none;
		color: var(--text-muted);
	}

	li a:hover strong,
	li a:hover .chevron {
		color: var(--accent);
	}

	.more {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--accent);
		font-weight: 600;
	}

	@media (max-width: 480px) {
		.next {
			padding: var(--space-4);
		}
	}
</style>
