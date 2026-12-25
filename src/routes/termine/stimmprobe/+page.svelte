<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import PollDateRows from '#lib/components/PollDateRows.svelte';
	import Title from '#lib/components/Title.svelte';

	let { data, form } = $props();
	const saving = new FormState();

	// svelte-ignore state_referenced_locally
	let section = $state(data.choices?.sections[0] ?? '');
	// svelte-ignore state_referenced_locally
	let orchestra = $state(data.choices?.orchestras[0] ?? '');
	/** How many others the choice asks, so nobody proposes a rehearsal to an empty section. */
	const others = $derived(data.choices?.others.find((each) => each.section === section && each.orchestra === orchestra)?.count ?? 0);
</script>

<Title title={t.sectionals.title} />
<a class="back" href="/termine"><Icon name="back" size={16} />{t.polls.title}</a>
<PageHeader title={t.sectionals.title} lead={t.sectionals.lead} />

{#snippet pick(name: string, legend: string, choices: string[], value: string, choose: (value: string) => void)}
	<fieldset>
		<legend>{legend}</legend>
		{#each choices as choice (choice)}
			<label class="chip"><input type="radio" {name} value={choice} checked={choice === value} onchange={() => choose(choice)} /><span>{choice}</span></label>
		{/each}
	</fieldset>
{/snippet}

{#if !data.ready}
	<p class="msg info">{t.polls.notSetUp}</p>
{:else if !data.choices}
	<p class="msg info">{t.sectionals.notPlaying}</p>
{:else if !data.choices.sections.length}
	<p class="msg info">{t.sectionals.noInstrument} <a href="/meine-noten">{t.myParts.title}</a></p>
{:else}
	<form class="ui-card" method="POST" use:enhance={saving.submit()}>
		{@render pick('section', t.sectionals.section, data.choices.sections, section, (value) => (section = value))}
		{#if data.choices.orchestras.length > 1}
			{@render pick('orchestra', t.sectionals.orchestra, data.choices.orchestras, orchestra, (value) => (orchestra = value))}
		{/if}
		<p class="asked" class:none={!others} aria-live="polite"><Icon name="users" size={16} />{t.sectionals.others(others)}</p>
		<PollDateRows hint={t.sectionals.datesHint} min={data.today} single />
		<label class="field">{t.sectionals.place}<input name="place" maxlength="120" placeholder={t.sectionals.placeHint} autocomplete="off" /></label>
		<label class="field">{t.sectionals.what}<textarea name="note" maxlength="1000" rows="2" placeholder={t.sectionals.whatHint}></textarea></label>
		{#if form?.error}<p class="msg error" role="alert">{form.error}</p>{/if}
		<div>
			<button class="btn" disabled={saving.busy || !others}><Icon name="users" size={16} />{t.sectionals.send}</button>
		</div>
		<p class="ui-hint">{t.sectionals.noMessage}</p>
	</form>
{/if}

<style>
	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		margin-bottom: var(--space-3);
		color: var(--accent);
		font-weight: 600;
	}

	form {
		display: grid;
		gap: var(--space-4);
		max-width: 680px;
		padding: var(--space-4);
	}

	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		width: 100%;
		margin-bottom: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.chip {
		position: relative;
		cursor: pointer;
	}

	.chip input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.chip span {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--bg);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.chip input:checked + span {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.chip input:focus-visible + span {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}

	.asked {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-size: var(--text-sm);
	}

	.asked.none,
	.ui-hint {
		margin: 0;
		color: var(--text-muted);
	}
</style>
