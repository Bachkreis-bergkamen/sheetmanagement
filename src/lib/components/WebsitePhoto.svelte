<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import type { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { Focus } from '#lib/server/website-photos.ts';
	import Icon from './Icon.svelte';

	type Placed = { id: string; credit: string; de: string; en: string; focus: Focus };

	/** One place for a photo on the orchestra's website: what is there now, and choosing another from the album. */
	let {
		place,
		choices,
		max,
		page,
		saving,
		result,
		choosing = false,
		onpreview
	}: {
		place: { key: string; label: string; now?: Placed };
		choices: { id: string; caption?: string; credit: string; album: string }[];
		max: number;
		page: string;
		saving: FormState;
		result: { message?: string; saved?: boolean } | null;
		/** Opens with the photos to choose from. */
		choosing?: boolean;
		/** Called with each photo tried out, and with the saved one when the choice is dropped. */
		onpreview?: (photo: Placed | null) => void;
	} = $props();

	const p = t.website.photo;
	const focuses = Object.entries(p.focuses) as [Focus, string][];
	let open = $state(untrack(() => choosing && choices.length > 0));
	let form = $state<HTMLFormElement>();
	function preview() {
		if (!onpreview || !form) return;
		const data = new FormData(form);
		const field = (name: string) => String(data.get(name) ?? '');
		const choice = choices.find((one) => one.id === field('photo'));
		if (choice) onpreview({ id: choice.id, credit: choice.credit, de: field('de'), en: field('en'), focus: field('focus') as Focus });
	}
	function cancel() {
		open = false;
		onpreview?.(place.now ?? null);
	}
	const query = $derived(`&seite=${encodeURIComponent(page)}`);
</script>

<li class="ui-card">
	<strong>{place.label}</strong>
	{#if open}
		<form bind:this={form} class="choose" method="POST" onchange={preview} action="?/photo{query}" use:enhance={saving.submit({ onSuccess: () => (open = false) })}>
			<input type="hidden" name="key" value={place.key} />
			<fieldset>
				<legend>{p.which}</legend>
				<div class="choices">
					{#each choices as choice (choice.id)}
						<label>
							<input type="radio" name="photo" value={choice.id} required checked={choice.id === place.now?.id} />
							<img src="/api/fotos/{choice.id}/klein" alt={choice.caption ?? choice.album} loading="lazy" />
							<small>{choice.caption ?? choice.album} · {p.credit(choice.credit)}</small>
						</label>
					{/each}
				</div>
			</fieldset>
			<label class="field">{p.describeGerman}<input name="de" lang="de" required maxlength={max} value={place.now?.de ?? ''} /></label>
			<label class="field">{p.describeEnglish}<input name="en" lang="en" required maxlength={max} value={place.now?.en ?? ''} /></label>
			<small class="muted">{p.describeHint}</small>
			<label class="field">
				{p.focus}
				<select name="focus" value={place.now?.focus ?? 'center'}>
					{#each focuses as [value, label] (value)}<option {value}>{label}</option>{/each}
				</select>
			</label>
			{#if result?.message}<p class="msg error" role="alert">{result.message}</p>{/if}
			<div class="actions">
				<button class="btn" disabled={saving.busy}>{t.website.save}</button>
				<button class="btn ghost" type="button" onclick={cancel}>{t.website.cancel}</button>
			</div>
		</form>
	{:else}
		{#if place.now}
			<img class="now" src="/api/fotos/{place.now.id}/klein" alt={place.now.de} loading="lazy" />
			<small class="muted">{p.credit(place.now.credit)}</small>
		{:else}
			<p class="muted">{p.own}</p>
		{/if}
		{#if result?.message}<p class="msg error" role="alert">{result.message}</p>
		{:else if result?.saved}<p class="msg ok" role="status"><Icon name="check" size={16} />{t.website.saved}</p>{/if}
		{#if !choices.length}<p class="muted">{p.none} <a href="/fotos">{p.toAlbum}</a></p>{/if}
		<div class="actions">
			{#if choices.length}
				<button class="btn secondary small" type="button" onclick={() => (open = true)} aria-label={p.chooseFor(place.label)}><Icon name="camera" size={16} />{p.choose}</button>
			{/if}
			{#if place.now}
				<form method="POST" action="?/clearPhoto{query}" use:enhance={saving.submit()}>
					<input type="hidden" name="key" value={place.key} />
					<button class="btn ghost small" disabled={saving.busy}>{p.clear}</button>
				</form>
			{/if}
		</div>
	{/if}
</li>

<style>
	li,
	.choose {
		display: grid;
		gap: var(--space-3);
	}

	li {
		padding: var(--space-4) var(--space-5);
	}

	p {
		margin: 0;
	}

	p a {
		color: var(--accent);
		font-weight: 600;
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}

	.choices {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(46%, 150px), 1fr));
		gap: var(--space-3);
		max-height: 26rem;
		margin-top: var(--space-2);
		/* Room for the chosen photo's outline, which the scrolling box would cut off. */
		padding: 6px;
		overflow-y: auto;
	}

	.choices label {
		display: grid;
		gap: var(--space-1);
		align-content: start;
		cursor: pointer;
	}

	img {
		width: 100%;
		aspect-ratio: 3 / 2;
		border-radius: var(--radius-control);
		object-fit: cover;
	}

	.now {
		max-width: 240px;
	}

	.choices label:has(:checked) img {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
</style>
