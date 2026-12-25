<script lang="ts">
	import { enhance } from '$app/forms';
	import { config } from '#lib/config/index.ts';
	import { formatDay } from '#lib/events/format.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { DonationProject } from '#lib/server/donation-project.ts';
	import Icon from './Icon.svelte';

	/** The one thing the club collects money for, shown on the website: what, how much, how far. */
	let {
		project,
		choices,
		saved,
		problem
	}: {
		project: DonationProject | null;
		/** Photos approved for the website. */
		choices: { id: string; caption?: string; credit: string; album: string }[];
		saved: boolean;
		problem?: string;
	} = $props();
	const p = t.website.project;
	const saving = new FormState();
	const money = new Intl.NumberFormat(config.locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
	const state = $derived(project ? `${project.title.de}: ${p.progress(money.format(project.raised), money.format(project.goal))}${project.shown ? '' : ` · ${p.hidden}`}` : p.none);
</script>

<section class="ui-card project" aria-labelledby="project-title">
	<details class="ui-disclosure" open={saved || !!problem}>
		<summary><Icon name="heart" size={16} /><strong id="project-title">{p.title}</strong><span class="state">{state}</span></summary>
		<form method="POST" action="?/project" use:enhance={saving.submit()}>
			<p class="ui-hint">{p.hint}</p>
			{#if problem}<p class="msg error" role="alert">{problem}</p>{/if}
			<div class="pair">
				<label class="field">{p.nameDe}<input name="titleDe" lang="de" maxlength="80" required value={project?.title.de ?? ''} placeholder={p.namePlaceholder} /></label>
				<label class="field">{p.nameEn}<input name="titleEn" lang="en" maxlength="80" required value={project?.title.en ?? ''} /></label>
				<label class="field">{p.textDe}<textarea name="textDe" lang="de" rows="4" maxlength="1000" required>{project?.text.de ?? ''}</textarea></label>
				<label class="field">{p.textEn}<textarea name="textEn" lang="en" rows="4" maxlength="1000" required>{project?.text.en ?? ''}</textarea></label>
				<label class="field">{p.goal}<input name="goal" inputmode="numeric" required value={project?.goal ?? ''} /></label>
				<label class="field">{p.raised}<input name="raised" inputmode="numeric" value={project?.raised ?? 0} />{#if project}<small>{p.asOf(formatDay(project.asOf, config.locale))}</small>{/if}</label>
			</div>
			<label class="field">
				{p.photo}
				<select name="photo" value={project?.photo ?? ''}>
					<option value="">{p.noPhoto}</option>
					{#each choices as choice (choice.id)}<option value={choice.id}>{[choice.caption, choice.album, t.website.photo.credit(choice.credit)].filter(Boolean).join(' · ')}</option>{/each}
				</select>
			</label>
			<label class="check"><input type="checkbox" name="shown" checked={!!project?.shown} />{p.show}</label>
			<div class="actions">
				<button class="btn secondary" disabled={saving.busy}>{p.save}</button>
				{#if saved}<span class="saved" role="status"><Icon name="check" size={16} />{t.website.saved}</span>{/if}
			</div>
		</form>
	</details>
</section>

<style>
	.project {
		margin-bottom: var(--space-4);
	}

	.state {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	form {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}

	p {
		margin: 0;
	}

	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
		align-items: start;
		gap: var(--space-3);
	}

	small {
		color: var(--text-muted);
	}

	.check {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		cursor: pointer;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}

	.saved {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--ok);
		font-weight: 600;
	}
</style>
