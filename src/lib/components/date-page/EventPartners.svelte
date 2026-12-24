<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import Section from './Section.svelte';
	import type { FormResult, Program } from './types.ts';

	/** Concerts with other choirs and orchestras: kept in "Konzerte", the details in "Ensembles". */
	let { partnerForm, result: form }: { partnerForm: NonNullable<Program['partnerForm']>; result: FormResult } = $props();

	const partnersSave = new FormState();
</script>

<Section title={t.partners.title}>
	<form class="partners" method="POST" action="?/partners" use:enhance={partnersSave.submit()}>
		<p class="details-hint">{t.partners.lead}</p>
		{#if partnerForm.orchestras.length}
			<input type="hidden" name="ours" value="1" />
			<fieldset>
				<legend>{t.partners.ours}</legend>
				{#each partnerForm.orchestras as name (name)}
					<label class="pick">
						<input type="checkbox" name="orchestra" value={name} checked={partnerForm.ours.includes(name)} />{name}
					</label>
				{/each}
			</fieldset>
		{/if}
		{#if partnerForm.ensembles.length}
			<fieldset>
				<legend>{t.partners.known}</legend>
				{#each partnerForm.ensembles as ensemble (ensemble.shortName)}
					<label class="pick">
						<input type="checkbox" name="partner" value={ensemble.shortName} checked={partnerForm.chosen.includes(ensemble.shortName)} />
						{ensemble.name}{#if ensemble.shortName !== ensemble.name}<span class="muted">{ensemble.shortName}</span>{/if}
					</label>
				{/each}
			</fieldset>
		{/if}
		<label class="field">
			<span>{partnerForm.ensembles.length ? t.partners.others : t.partners.over}</span>
			<input name="others" maxlength="200" value={partnerForm.others} autocomplete="off" />
			<small>{t.partners.othersHint} <a href="/ensembles">{t.ensembles.manage}</a></small>
		</label>
		<label class="field">
			<span>{t.partners.organizer}</span>
			<select name="organizer">
				<option value="" selected={!partnerForm.organizer}>{t.partners.us(partnerForm.us)}</option>
				{#each partnerForm.ensembles as ensemble (ensemble.shortName)}
					<option value={ensemble.shortName} selected={partnerForm.organizer === ensemble.shortName}>{ensemble.name}</option>
				{/each}
				{#if partnerForm.organizer && !partnerForm.ensembles.some((e) => e.shortName === partnerForm.organizer)}
					<option value={partnerForm.organizer} selected>{partnerForm.organizer}</option>
				{/if}
			</select>
			<small>{t.partners.organizerHint}</small>
		</label>
		{#if form?.partnersError}<p class="msg error" role="alert">{form.partnersError}</p>{/if}
		<div class="details-actions">
			<button class="btn secondary small" disabled={partnersSave.busy}>{t.partners.save}</button>
			{#if form?.partnersSaved}<span class="saved-inline" role="status"><Icon name="check" size={16} />{t.partners.saved}</span>{/if}
		</div>
	</form>
</Section>

<style>
	.partners {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		font-size: var(--text-sm);
	}

	.partners fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		margin: 0;
		padding: 0;
		border: 0;
	}

	.partners legend {
		margin-bottom: var(--space-1);
		font-weight: 600;
	}

	.pick {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 36px;
		cursor: pointer;
	}

	.pick input {
		width: 18px;
		height: 18px;
		accent-color: var(--accent);
	}

	.pick .muted {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.partners small {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.details-hint {
		margin: 0;
		color: var(--text-muted);
	}

	.details-actions {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.saved-inline {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--ok);
		font-weight: 600;
	}
</style>
