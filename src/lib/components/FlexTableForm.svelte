<script lang="ts">
	import { enhance } from '$app/forms';
	import { config } from '#lib/config/index.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { flexKeysOf, type FlexScope } from '#lib/music/flex-form.ts';
	import Icon from './Icon.svelte';
	import Segmented from './Segmented.svelte';

	/** Who plays which voice of a flexible arrangement: one table for all orchestras, and what each does differently. */
	let {
		flex,
		form
	}: {
		flex: { scopes: FlexScope[]; addable: { value: string; label: string }[] };
		form: { flexScope?: string; flexMessage?: string; flexSaved?: boolean } | null;
	} = $props();

	const saving = new FormState();
	const keys = flexKeysOf(config);

	// svelte-ignore state_referenced_locally
	let open = $state(form?.flexScope !== undefined);
	// svelte-ignore state_referenced_locally
	let orchestra = $state(form?.flexScope ?? '');
	const scope = $derived(flex.scopes.find((each) => each.orchestra === orchestra) ?? flex.scopes[0]);
	const options = $derived(flex.scopes.map((each) => ({ value: each.orchestra, label: each.orchestra || t.settings.flex.all })));
	const addable = $derived(flex.addable.filter((instrument) => !scope.rows.some((row) => row.player === instrument.value)));
	const answer = $derived(form && form.flexScope === scope.orchestra ? form : null);
	let added = $state('');
</script>

<form method="POST" action="?/flex" use:enhance={saving.submit()}>
	<details class="ui-card card" bind:open>
		<summary><h2><Icon name="parts" size={18} />{t.settings.flex.title}</h2></summary>
		<div class="body">
			<p class="hint">{t.settings.flex.lead}</p>
			{#if flex.scopes.length > 1}
				<div class="scope">
					<span>{t.settings.flex.scope}</span>
					<Segmented {options} bind:value={orchestra} label={t.settings.flex.scope} />
				</div>
			{/if}
			<p class="hint">{scope.orchestra ? t.settings.flex.emptyOrchestra(scope.orchestra) : t.settings.flex.empty}</p>
			<input type="hidden" name="orchestra" value={scope.orchestra} />
			{#key scope.orchestra}
				<div class="table" role="table" aria-label={t.settings.flex.title}>
					<div class="row head" role="row">
						<span role="columnheader">{t.settings.flex.player}</span>
						<span role="columnheader">{t.settings.flex.key}</span>
						<span role="columnheader">{t.settings.flex.voices}</span>
					</div>
					{#each scope.rows as row (row.player)}
						<div class="row" class:own={!!(row.key || row.voices)} role="row">
							<span class="word" role="rowheader">{row.label}<input type="hidden" name="player" value={row.player} /></span>
							<span role="cell">
								<select name="key" value={row.key} aria-label="{t.settings.flex.key}: {row.label}">
									{#if row.aboveKey}<option value="">{row.aboveKey}</option>{/if}
									{#each keys.filter((key) => key !== row.aboveKey) as key (key)}<option value={key}>{key}</option>{/each}
								</select>
							</span>
							<span role="cell">
								<input name="voices" value={row.voices} placeholder={row.aboveVoices} maxlength="30" autocomplete="off" aria-label="{t.settings.flex.voices}: {row.label}" />
							</span>
						</div>
					{/each}
					<div class="row" role="row">
						<span role="rowheader">
							<select name="player" bind:value={added} aria-label={t.settings.flex.add}>
								<option value="">{t.settings.flex.add} …</option>
								{#each addable as instrument (instrument.value)}<option value={instrument.value}>{instrument.label}</option>{/each}
							</select>
						</span>
						<span role="cell">
							<select name="key" aria-label="{t.settings.flex.key}: {t.settings.flex.add}">
								{#each keys as key (key)}<option value={key}>{key}</option>{/each}
							</select>
						</span>
						<span role="cell">
							<input name="voices" maxlength="30" autocomplete="off" required={!!added} aria-label="{t.settings.flex.voices}: {t.settings.flex.add}" />
						</span>
					</div>
				</div>
			{/key}
			{#if answer?.flexMessage}<p class="msg error" role="alert">{answer.flexMessage}</p>{/if}
			<div class="actions">
				<button class="btn secondary" disabled={saving.busy}><Icon name="check" size={16} />{t.settings.flex.save}</button>
				{#if answer?.flexSaved}<span class="saved" role="status"><Icon name="check" size={16} />{t.settings.flex.saved}</span>{/if}
			</div>
		</div>
	</details>
</form>

<style>
	form {
		margin-top: var(--space-5);
	}

	.body {
		display: grid;
		gap: var(--space-3);
		padding-top: var(--space-2);
	}

	h2 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-size: var(--text-lg);
	}

	summary {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap);
		cursor: pointer;
		list-style: none;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary::after {
		content: '';
		flex: none;
		width: 8px;
		height: 8px;
		margin-left: auto;
		border-right: 2px solid var(--text-muted);
		border-bottom: 2px solid var(--text-muted);
		transform: rotate(45deg);
		transition: transform var(--fast) var(--ease);
	}

	details[open] summary::after {
		transform: rotate(-135deg);
	}

	.hint {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.scope {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		font-size: var(--text-sm);
	}

	.table {
		display: grid;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1.4fr) 76px minmax(0, 1fr);
		gap: var(--space-3);
		align-items: center;
		padding: var(--space-2) 0;
		border-top: 1px solid var(--hairline);
	}

	.head {
		border-top: 0;
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 650;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.word {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	/* Chosen here rather than taken from the table above. */
	.own .word {
		color: var(--accent);
	}

	input:not([type='hidden']),
	select {
		width: 100%;
		min-width: 0;
		padding: 7px var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-s);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: max(var(--control-min), var(--text-sm));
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
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.msg {
		margin: 0;
	}
</style>
