<script lang="ts">
	import { untrack } from 'svelte';
	import { page as address } from '$app/state';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import Title from '#lib/components/Title.svelte';
	import WebsiteConcerts from '#lib/components/WebsiteConcerts.svelte';
	import WebsiteEditor from '#lib/components/WebsiteEditor.svelte';
	import WebsiteList from '#lib/components/WebsiteList.svelte';
	import WebsiteProject from '#lib/components/WebsiteProject.svelte';
	import WebsiteWanted from '#lib/components/WebsiteWanted.svelte';

	let { data, form: result } = $props();
	/** What a change to a text or photo answered. */
	const form = $derived(result?.key === undefined ? null : result);
	const saving = new FormState();
	const e = t.website.live;

	/** The page of the website; ?seite=… opens one. */
	let pageId = $state(
		untrack(() => {
			const pages = data.state === 'ready' ? data.pages : [];
			return (pages.find((page) => page.id === address.url.searchParams.get('seite')) ?? pages[0])?.id ?? '';
		})
	);
	/** The website itself to click in, or its texts as a list. */
	let view = $state<'live' | 'list'>('live');
	let silent = $state(false);
</script>

<Title title={t.website.title} />
<PageHeader title={t.website.title} lead={t.website.lead} />

{#if data.concerts}
	<section class="concerts" aria-labelledby="concerts-title">
		<h2 id="concerts-title">{t.concert.publish.gapsTitle}</h2>
		<p class="ui-hint">{data.concerts.length ? t.concert.publish.gapsLead : t.concert.publish.gapsNone}</p>
		{#if data.concerts.length}<WebsiteConcerts concerts={data.concerts} />{/if}
	</section>
{/if}

{#if data.state === 'not-connected'}
	<p class="msg info">{t.website.notConnected}</p>
{:else}
	{@const current = data.pages.find((page) => page.id === pageId) ?? data.pages[0]}
	{@const live = view === 'live' && data.site}
	<WebsiteWanted wanted={data.wanted} saved={!!result?.wantedSaved} />
	<WebsiteProject project={data.project} choices={data.choices} saved={!!result?.projectSaved} problem={result?.projectError} />
	<div class="top">
		<nav aria-label={t.website.pages}>
			{#each data.pages as page (page.id)}
				<button type="button" aria-current={page.id === current.id ? 'page' : undefined} onclick={() => (pageId = page.id)}>
					{page.title}{#if page.changed && !live}<span class="count">{t.website.changedCount(page.changed)}</span>{/if}
				</button>
			{/each}
		</nav>
		{#if data.site}
			<Segmented
				options={[
					{ value: 'live', label: e.live, icon: 'eye' },
					{ value: 'list', label: e.list, icon: 'list' }
				]}
				bind:value={view}
				label={e.view}
				onchange={() => (silent = false)}
			/>
		{/if}
	</div>

	{#if live && data.site}
		<WebsiteEditor
			site={data.site}
			pages={data.pages}
			choices={data.choices}
			max={data.max}
			descriptionMax={data.descriptionMax}
			bind:pageId
			{saving}
			{form}
			onsilent={() => ((view = 'list'), (silent = true))}
		/>
	{:else}
		{#if silent}<p class="msg info" role="status">{e.silent}</p>{/if}
		<h2>{current.title}</h2>
		{#key current.id}
			<WebsiteList page={current} choices={data.choices} max={data.max} descriptionMax={data.descriptionMax} {saving} {form} />
		{/key}
	{/if}
{/if}

<style>
	.concerts {
		margin-bottom: var(--space-5);
	}

	.concerts h2 {
		margin: 0 0 var(--space-1);
		font-size: var(--text-lg);
	}

	.concerts p {
		margin: 0 0 var(--space-3);
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3) var(--space-4);
		margin-bottom: var(--space-4);
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	nav button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 40px;
		padding: 0 var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
	}

	nav button[aria-current] {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.count {
		font-size: var(--text-xs);
	}

	/* One row to swipe through, so the website below keeps the screen. */
	@media (max-width: 720px) {
		nav {
			flex-wrap: nowrap;
			max-width: 100%;
			overflow-x: auto;
		}

		nav button {
			min-height: var(--tap);
		}
	}
</style>
