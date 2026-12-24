<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import WebsitePhoto from '#lib/components/WebsitePhoto.svelte';

	let { data, form } = $props();
	const saving = new FormState();
	/** The text whose form is open; one at a time. */
	let editing = $state<string | null>(null);
	const languages = [
		{ lang: 'de', label: t.website.german },
		{ lang: 'en', label: t.website.english }
	] as const;
</script>

<Title title={t.website.title} />
<PageHeader title={t.website.title} lead={t.website.lead} />

{#if data.state === 'not-connected'}
	<p class="msg info">{t.website.notConnected}</p>
{:else}
	<nav class="pages" aria-label={t.website.pages}>
		{#each data.pages as page (page.id)}
			<a href="?seite={encodeURIComponent(page.id)}" aria-current={page.id === data.page.id ? 'page' : undefined}>
				{page.title}{#if page.changed}<span class="count">{t.website.changedCount(page.changed)}</span>{/if}
			</a>
		{/each}
	</nav>

	<h2>{data.page.title}</h2>
	{#if data.page.photos.length}
		<h3 class="ui-label photos-title">{t.website.photos}</h3>
		<ul class="texts">
			{#each data.page.photos as place (place.key)}
				<WebsitePhoto {place} choices={data.choices} max={data.descriptionMax} page={data.page.id} {saving} result={form?.key === place.key ? form : null} />
			{/each}
		</ul>
		<h3 class="ui-label texts-title">{t.website.texts}</h3>
	{/if}
	<ul class="texts">
		{#each data.page.texts as text (text.key)}
			{@const open = editing === text.key}
			<li class="ui-card">
				{#if open}
					<form method="POST" action="?/save&seite={encodeURIComponent(data.page.id)}" use:enhance={saving.submit({ onSuccess: () => (editing = null) })}>
						<input type="hidden" name="key" value={text.key} />
						{#each languages as { lang, label } (lang)}
							<label class="field">
								{label}
								<textarea name={lang} {lang} required maxlength={data.max} rows={Math.min(10, Math.ceil(text.now[lang].length / 60) + 1)}>{text.now[lang]}</textarea>
							</label>
						{/each}
						{#if form?.key === text.key && 'message' in form}<p class="msg error" role="alert">{form.message}</p>{/if}
						<div class="actions">
							<button class="btn" disabled={saving.busy}>{t.website.save}</button>
							<button class="btn ghost" type="button" onclick={() => (editing = null)}>{t.website.cancel}</button>
						</div>
					</form>
				{:else}
					<p><span class="lang" title={languages[0].label}>DE</span><span lang="de">{text.now.de}</span></p>
					<p class="muted"><span class="lang" title={languages[1].label}>EN</span><span lang="en">{text.now.en}</span></p>
					{#if text.check}<p class="msg info">{text.check === 'en' ? t.website.checkEnglish : t.website.checkGerman}</p>{/if}
					{#if form?.key === text.key}
						{#if 'message' in form}<p class="msg error" role="alert">{form.message}</p>{:else}<p class="msg ok" role="status"><Icon name="check" size={16} />{t.website.saved}</p>{/if}
					{/if}
					<div class="actions">
						<button class="btn secondary small" type="button" onclick={() => (editing = text.key)} aria-label={t.website.editOf(text.now.de.slice(0, 60))}><Icon name="edit" size={16} />{t.website.edit}</button>
						{#if text.canUndo || text.changed}
							<form method="POST" action="?/undo&seite={encodeURIComponent(data.page.id)}" class="actions" use:enhance={saving.submit()}>
								<input type="hidden" name="key" value={text.key} />
								{#if text.canUndo}<button class="btn ghost small" disabled={saving.busy}><Icon name="history" size={16} />{t.website.undo}</button>{/if}
								{#if text.changed}<button class="btn ghost small" formaction="?/reset&seite={encodeURIComponent(data.page.id)}" disabled={saving.busy}>{t.website.reset}</button>{/if}
							</form>
						{/if}
						{#if text.at}<small class="muted">{t.website.changedAt(text.at)}</small>{/if}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.pages {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-6);
	}

	.pages a {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 40px;
		padding: 0 var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--surface);
		color: var(--text);
		font-size: var(--text-sm);
		font-weight: 600;
		text-decoration: none;
	}

	.pages a[aria-current] {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.count {
		font-size: var(--text-xs);
	}

	.photos-title {
		margin-top: var(--space-4);
	}

	.texts-title {
		margin-top: var(--space-6);
	}

	.texts {
		display: grid;
		gap: var(--space-4);
		margin: var(--space-4) 0 0;
		padding: 0;
		list-style: none;
	}

	.texts li,
	.texts li > form:not(.actions) {
		display: grid;
		gap: var(--space-3);
	}

	.texts li {
		padding: var(--space-4) var(--space-5);
	}

	.texts li > p:not(.msg) {
		display: grid;
		grid-template-columns: 1.75rem minmax(0, 1fr);
		align-items: baseline;
	}

	.lang {
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 650;
	}

	.texts p {
		margin: 0;
		max-width: 75ch;
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
</style>
