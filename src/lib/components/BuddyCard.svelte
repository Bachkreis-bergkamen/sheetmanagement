<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { mailTo } from '#lib/newcomers/newcomers.ts';
	import Avatar from './Avatar.svelte';
	import Icon from './Icon.svelte';

	/** The member's own side of a pair (#667), on the start page and /patenschaften: who is there for them, or whom they look after. */
	let { buddy, newcomers }: { buddy: { name: string; email: string; instrument: string } | null; newcomers: { name: string; instrument: string }[] } = $props();
	const tx = t.buddies;
</script>

{#if buddy}
	<section class="ui-card" aria-label={tx.yours}>
		<Avatar name={buddy.name} instrument={buddy.instrument} />
		<div>
			<span class="kicker">{tx.yours}</span>
			<strong>{buddy.name}{buddy.instrument ? ` · ${buddy.instrument}` : ''}</strong>
			<p>{tx.yoursText(buddy.name.split(' ')[0])}</p>
			<a class="btn small secondary" href={mailTo(buddy.email, tx.mailSubject, '')}><Icon name="mail" size={14} />{tx.write}</a>
		</div>
	</section>
{/if}
{#if newcomers.length}
	<section class="ui-card" aria-label={tx.helping}>
		<Avatar name={newcomers[0].name} instrument={newcomers[0].instrument} />
		<div>
			<span class="kicker">{tx.helping}</span>
			{#each newcomers as person (person.name)}<strong>{person.name}{person.instrument ? ` · ${person.instrument}` : ''}</strong>{/each}
			<p>{tx.helpingText}</p>
		</div>
	</section>
{/if}

<style>
	section {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
	}

	div {
		display: grid;
		flex: 1;
		gap: var(--space-1);
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.kicker,
	p {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	p {
		margin: 0;
	}

	.btn {
		justify-self: start;
		margin-top: var(--space-2);
	}
</style>
