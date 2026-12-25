<script lang="ts">
	import { enhance } from '$app/forms';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { formatDay } from '#lib/events/format.ts';
	import { askFirst, FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';

	/** Memories from the website: read, corrected and approved, or deleted. */
	let { data, form } = $props();
	const s = t.stories;
	const saving = new FormState();
	type Story = (typeof data.waiting)[number];
	const failed = $derived(form && 'id' in form ? form.id : undefined);
</script>

<Title title={s.title} />
<Crumbs items={[{ href: '/fotos', label: t.album.title }]} />
<PageHeader title={s.title} lead={s.lead} />

{#if form && 'message' in form && form.message}
	<p class="msg error" role="alert">{form.message}</p>
{:else if form && ('saved' in form || 'removed' in form)}
	<p class="msg ok" role="status"><Icon name="check" size={16} />{'saved' in form ? s.saved : s.removed}</p>
{/if}

{#snippet editor(story: Story, waiting: boolean)}
	{#if story.photo}
		<a class="photo" href="/api/geschichten/{story.id}/gross" target="_blank" rel="noopener"><img src="/api/geschichten/{story.id}/klein" alt={s.photo} loading="lazy" /></a>
		<p class="ui-hint">{s.consent}</p>
	{/if}
	<form method="POST" action="?/approve" use:enhance={saving.submit()}>
		<input type="hidden" name="id" value={story.id} />
		<label class="field">{s.year}<input class="year" type="number" name="year" inputmode="numeric" min={data.years.from} max={data.years.to} required value={story.year} /></label>
		<label class="field">{s.text}<textarea name="text" rows="5" minlength={data.length.min} maxlength={data.length.max} required>{story.text}</textarea></label>
		<label class="field">{s.name}<input name="name" maxlength={data.length.name} value={story.name} /></label>
		{#if story.photo}<label class="check"><input type="checkbox" name="dropPhoto" />{s.dropPhoto}</label>{/if}
		<div class="ui-actions"><button class="btn small" class:secondary={!waiting} disabled={saving.busy}><Icon name="check" size={16} />{waiting ? s.approve : s.save}</button></div>
	</form>
	<form method="POST" action="?/remove" use:enhance={saving.submit()} onsubmit={askFirst(s.confirmRemove)}>
		<input type="hidden" name="id" value={story.id} />
		<button class="btn ghost small" disabled={saving.busy}><Icon name="trash" size={14} />{s.remove}</button>
	</form>
{/snippet}

<section aria-labelledby="open-title">
	<h2 id="open-title">{s.open}</h2>
	{#if data.waiting.length}
		<p class="ui-hint">{s.hint}</p>
		<ul>
			{#each data.waiting as story (story.id)}
				<li class="ui-card">
					<p class="ui-hint">{s.sent(formatDay(story.sentAt.slice(0, 10), config.locale))}</p>
					{@render editor(story, true)}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="msg info">{s.empty}</p>
	{/if}
</section>

<section aria-labelledby="shown-title">
	<h2 id="shown-title">{s.shown}</h2>
	{#if data.shown.length}
		<ul>
			{#each data.shown as story (story.id)}
				<li class="ui-card">
					<details class="ui-disclosure" open={failed === story.id}>
						<summary><strong>{story.year}</strong> {story.name || s.noName}<span class="start">{story.text}</span></summary>
						{@render editor(story, false)}
					</details>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="ui-hint">{s.noneShown}</p>
	{/if}
</section>

<style>
	section {
		margin-bottom: var(--space-6);
	}

	ul {
		display: grid;
		gap: var(--space-3);
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}

	li,
	form {
		display: grid;
		gap: var(--space-3);
	}

	form > .btn {
		justify-self: start;
	}

	li p {
		margin: 0;
	}

	details > :global(* + *) {
		margin-top: var(--space-3);
	}

	.start {
		display: block;
		overflow: hidden;
		color: var(--text-muted);
		font-size: var(--text-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.photo img {
		display: block;
		max-width: min(100%, 20rem);
		height: auto;
		border-radius: var(--radius-control);
	}

	.year {
		max-width: 8rem;
	}

	.check {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
	}
</style>
