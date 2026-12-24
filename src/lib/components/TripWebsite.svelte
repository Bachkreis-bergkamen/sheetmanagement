<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { PublicTripDetails } from '#lib/server/public-trips.ts';
	import Icon from './Icon.svelte';

	/** The trip on the orchestra's website (#334), for its organisers: publish, change what it shows, withdraw. */
	let { published, details, saved }: { published: boolean; details: PublicTripDetails; saved?: 'published' | 'withdrawn' } = $props();
	const w = t.trips.website;
	const saving = new FormState();
</script>

<details class="ui-card ui-disclosure website" open={!!saved}>
	<summary><Icon name="globe" size={16} />{w.title}<span class="state" class:on={published}>{published ? w.on : w.off}</span></summary>
	{#if saved}<p class="msg ok" role="status"><Icon name="check" size={16} />{w.saved[saved]}</p>{/if}
	<form method="POST" action="?/website" use:enhance={saving.submit()}>
		<p class="ui-hint">{w.hint}</p>
		<label class="field">
			{w.textDe}
			<textarea name="textDe" lang="de" maxlength="2000">{details.text?.de ?? ''}</textarea>
		</label>
		<label class="field">
			{w.textEn}
			<textarea name="textEn" lang="en" maxlength="2000">{details.text?.en ?? ''}</textarea>
		</label>
		<label class="places">
			<input type="checkbox" name="places" checked={!!details.places} />
			<span>{w.places}<small>{w.placesHint}</small></span>
		</label>
		<div class="actions">
			<button class="btn secondary" disabled={saving.busy}><Icon name={published ? 'check' : 'globe'} size={16} />{published ? w.save : w.publish}</button>
			{#if published}<button class="btn ghost" name="withdraw" value="on" disabled={saving.busy}>{w.withdraw}</button>{/if}
		</div>
	</form>
</details>

<style>
	.state {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.state.on {
		color: var(--ok);
		font-weight: 600;
	}

	form {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}

	form p {
		margin: 0;
	}

	.places {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
	}

	small {
		display: block;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
