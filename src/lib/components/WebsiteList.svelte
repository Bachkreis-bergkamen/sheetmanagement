<script lang="ts">
	import { enhance } from '$app/forms';
	import type { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { PageData } from '../../routes/website/$types';
	import Icon from './Icon.svelte';
	import WebsitePhoto from './WebsitePhoto.svelte';

	/** One page of the orchestra's website as a list of its photos and texts: without the preview, e.g. for a screen reader. */
	type Ready = Extract<PageData, { state: 'ready' }>;
	let {
		page,
		choices,
		max,
		descriptionMax,
		saving,
		form
	}: Pick<Ready, 'choices' | 'max' | 'descriptionMax'> & { page: Ready['pages'][number]; saving: FormState; form: { key: string; message?: string; saved?: boolean } | null } = $props();
	/** The text whose form is open; one at a time. */
	let editing = $state<string | null>(null);
	const languages = [
		{ lang: 'de', label: t.website.german },
		{ lang: 'en', label: t.website.english }
	] as const;
</script>

{#if page.photos.length}
	<h3 class="ui-label photos-title">{t.website.photos}</h3>
	<ul class="texts">
		{#each page.photos as place (place.key)}
			<WebsitePhoto {place} choices={choices} max={descriptionMax} page={page.id} {saving} result={form?.key === place.key ? form : null} />
		{/each}
	</ul>
	<h3 class="ui-label texts-title">{t.website.texts}</h3>
{/if}
<ul class="texts">
	{#each page.texts as text (text.key)}
		{@const open = editing === text.key}
		<li class="ui-card">
			{#if open}
				<form method="POST" action="?/save&seite={encodeURIComponent(page.id)}" use:enhance={saving.submit({ onSuccess: () => (editing = null) })}>
					<input type="hidden" name="key" value={text.key} />
					{#each languages as { lang, label } (lang)}
						<label class="field">
							{label}
							<textarea name={lang} {lang} required maxlength={max} rows={Math.min(10, Math.ceil(text.now[lang].length / 60) + 1)}>{text.now[lang]}</textarea>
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
						<form method="POST" action="?/undo&seite={encodeURIComponent(page.id)}" class="actions" use:enhance={saving.submit()}>
							<input type="hidden" name="key" value={text.key} />
							{#if text.canUndo}<button class="btn ghost small" disabled={saving.busy}><Icon name="history" size={16} />{t.website.undo}</button>{/if}
							{#if text.changed}<button class="btn ghost small" formaction="?/reset&seite={encodeURIComponent(page.id)}" disabled={saving.busy}>{t.website.reset}</button>{/if}
						</form>
					{/if}
					{#if text.at}<small class="muted">{t.website.changedAt(text.at)}</small>{/if}
				</div>
			{/if}
		</li>
	{/each}
</ul>

<style>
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
