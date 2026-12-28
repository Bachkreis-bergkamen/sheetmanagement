<script lang="ts">
	import { onMount } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { searchThereUrl, type FoundWork } from '#lib/music/imslp-search.ts';
	import Icon from '../Icon.svelte';
	import ScorePicker from './ScorePicker.svelte';

	/**
	 * Looking a work up on IMSLP. The download stays the member's: IMSLP shows each edition's
	 * licence there, and other sites can't fetch its files. Tapping a work says how, and the file
	 * picked there gets the work's title and composer.
	 */
	let { chosen = $bindable(null), onpick }: { chosen?: FoundWork | null; onpick: (files: File[]) => void } = $props();

	const tx = t.ownScores.search;
	/** The last search: a phone may start the app anew after the visit to IMSLP. */
	const KEPT = 'eigene-noten-suche';

	let text = $state('');
	let searched = $state('');
	let works = $state.raw<FoundWork[] | null>(null);
	let busy = $state(false);
	let problem = $state('');

	onMount(() => {
		try {
			const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null');
			if (kept) ({ text, works, chosen } = kept), (searched = text);
		} catch {
			// Nothing kept, then.
		}
	});
	function keep() {
		try {
			sessionStorage.setItem(KEPT, JSON.stringify({ text: searched, works, chosen }));
		} catch {
			// Only a convenience.
		}
	}

	async function search(event: SubmitEvent) {
		event.preventDefault();
		if (busy || text.trim().length < 2) return;
		problem = '';
		if (!navigator.onLine) return void (problem = tx.offline);
		busy = true;
		works = null;
		chosen = null;
		searched = text.trim();
		try {
			const response = await fetch(`/api/ueben/imslp?${new URLSearchParams({ suche: searched })}`, { headers: { accept: 'application/json' } });
			if (response.ok) works = await response.json();
			else problem = response.status === 429 ? tx.tooMany : t.imslp.unavailable;
		} catch {
			problem = t.imslp.unavailable;
		} finally {
			busy = false;
			keep();
		}
	}

	function choose(work: FoundWork) {
		chosen = chosen?.url === work.url ? null : work;
		keep();
	}
</script>

<section class="ui-card" aria-labelledby="imslp">
	<div class="intro">
		<h2 id="imslp">{tx.title}</h2>
		<p class="ui-hint">{tx.lead}</p>
	</div>
	<form role="search" onsubmit={search}>
		<label class="field">
			{tx.label}
			<input type="search" bind:value={text} placeholder={tx.placeholder} maxlength="120" autocomplete="off" required minlength="2" />
		</label>
		<button class="btn" disabled={busy}><Icon name="search" size={16} />{busy ? tx.searching : tx.button}</button>
	</form>

	<div aria-live="polite">
		{#if problem}<p class="msg error">{problem}</p>{/if}
		{#if works && !works.length}<p class="ui-hint">{tx.none}</p>{/if}
	</div>

	{#if works?.length}
		<ul class="works" aria-label={tx.results}>
			{#each works as work (work.url)}
				{@const open = chosen?.url === work.url}
				<li>
					<button type="button" class="work" aria-expanded={open} onclick={() => choose(work)}>
						<span class="text"><strong>{work.title}</strong><small>{work.composer}</small></span>
						<Icon name={open ? 'down' : 'chevron'} size={16} />
					</button>
					{#if open}
						<ol aria-label={tx.steps}>
							<li><span>{tx.stepOpen}</span><a class="btn secondary" href={work.url} target="_blank" rel="noopener noreferrer"><Icon name="external" size={16} />{tx.open}</a></li>
							<li><span>{tx.stepLoad}</span></li>
							<li><span>{tx.stepAdd}</span><ScorePicker label={tx.choose} {onpick} /></li>
						</ol>
						<p class="ui-hint licence">{tx.licence}</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if works || problem}
		<p class="ui-actions"><a href={searchThereUrl(searched)} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />{tx.there}</a></p>
	{/if}
</section>

<style>
	section {
		display: grid;
		gap: var(--space-4);
	}

	.intro {
		display: grid;
		gap: var(--space-1);
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	p {
		margin: 0;
	}

	form {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3);
	}

	form .field {
		flex: 1 1 240px;
	}

	.works,
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.works > li + li {
		border-top: 1px solid var(--hairline);
	}

	.work {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: 56px;
		padding: var(--space-2) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.work:hover strong {
		color: var(--accent);
	}

	.text {
		display: grid;
		flex: 1;
		min-width: 0;
	}

	.text strong {
		font-weight: 600;
	}

	.text small {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	ol {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-2) 0 var(--space-3);
		counter-reset: step;
	}

	ol li {
		position: relative;
		display: grid;
		justify-items: start;
		gap: var(--space-2);
		min-height: 26px;
		padding-left: calc(26px + var(--space-3));
		counter-increment: step;
	}

	ol li::before {
		position: absolute;
		left: 0;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--accent-soft);
		color: var(--accent);
		content: counter(step);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.licence {
		padding-bottom: var(--space-4);
	}
</style>
