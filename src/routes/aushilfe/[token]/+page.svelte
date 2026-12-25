<script lang="ts">
	import AuthCard from '#lib/components/AuthCard.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';

	/** Everything someone helping out at a concert needs (#620), and nothing else. */
	let { data } = $props();
	const tx = t.standIns;
	const found = $derived(data.found);
	const partUrl = (id: string) => `/aushilfe/${data.token}/noten/${encodeURIComponent(id)}`;
</script>

<svelte:head><meta name="referrer" content="no-referrer" /></svelte:head>
<Title title={found?.concert.title ?? tx.endedTitle} />

{#snippet when(date: NonNullable<typeof found>['concert'])}
	<p class="when"><Icon name="calendar" size={16} />{date.when}</p>
	{#if date.location}
		<p class="when"><Icon name="pin" size={16} /><a href={date.mapUrl} target="_blank" rel="noopener noreferrer">{date.location}</a></p>
	{/if}
	{#if date.info.length}
		<dl>
			{#each date.info as line (line.key)}<div><dt>{line.label}</dt><dd>{line.text}</dd></div>{/each}
		</dl>
	{/if}
	{#if date.pieces.length}<p class="ui-hint">{tx.pieces}: {date.pieces.join(', ')}</p>{/if}
{/snippet}

{#if found}
	<div class="page">
		<header>
			<h1>{found.concert.title}</h1>
			<p class="lead">{tx.hello(found.firstName)} {tx.youPlay(found.part)}</p>
		</header>

		<section class="ui-card" aria-labelledby="concert">
			<h2 id="concert">{tx.concert}</h2>
			{@render when(found.concert)}
		</section>

		<section aria-labelledby="program">
			<h2 id="program">{tx.program}</h2>
			{#if found.program.length}
				<ol class="ui-list">
					{#each found.program as item, i (i)}
						<li>
							<span class="piece">
								<strong>{item.title}</strong>
								{#if item.subtitle || item.orchestra}<span class="ui-hint">{[item.subtitle, item.orchestra].filter(Boolean).join(' · ')}</span>{/if}
							</span>
							<span class="parts">
								{#each item.parts as part (part.id)}
									<a class="btn secondary small" href={partUrl(part.id)} target="_blank"><Icon name="file" size={14} />{part.label}<span class="sr-only"> ({item.title})</span></a>
								{:else}
									<span class="ui-hint">{tx.noPart}</span>
								{/each}
							</span>
						</li>
					{/each}
				</ol>
			{:else}
				<p class="msg info">{tx.noProgram}</p>
			{/if}
		</section>

		{#if found.rehearsals.length}
			<section aria-labelledby="rehearsals">
				<h2 id="rehearsals">{tx.rehearsals}</h2>
				<ul class="ui-list">
					{#each found.rehearsals as rehearsal (rehearsal.id)}
						<li class="date"><h3>{rehearsal.title}</h3>{@render when(rehearsal)}</li>
					{/each}
				</ul>
			</section>
		{/if}

		<p class="ui-hint">{tx.privacy}</p>
	</div>
{:else}
	<AuthCard>
		<h1>{tx.endedTitle}</h1>
		<p class="msg error" role="alert">{tx.ended}</p>
	</AuthCard>
{/if}

<style>
	.page {
		display: grid;
		gap: var(--space-6);
		max-width: 680px;
		margin: 0 auto;
	}

	h1,
	h2,
	h3,
	p,
	dl,
	dd {
		margin: 0;
	}

	.lead {
		margin-top: var(--space-2);
		color: var(--text-muted);
	}

	h2 {
		margin-bottom: var(--space-3);
		font-size: var(--text-xl);
	}

	h3 {
		font-size: var(--text-md);
	}

	.ui-card,
	.date {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4);
	}

	.when {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
	}

	.when :global(svg) {
		flex: none;
		align-self: center;
	}

	dl {
		display: grid;
		gap: var(--space-1);
	}

	dl div {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-2);
	}

	dt {
		color: var(--text-muted);
	}

	ol,
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	ol li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		padding: var(--space-3) var(--space-4);
	}

	.piece {
		display: grid;
		min-width: 0;
	}

	.parts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
