<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import Section from './Section.svelte';
	import type { FormResult } from './types.ts';

	/** The switch that lets the orchestra's website invite to this rehearsal, saved at once. */
	let { open, result }: { open: boolean; result: FormResult } = $props();
	const save = new FormState();
</script>

<Section title={t.concert.openRehearsal.title}>
	<form method="POST" action="?/openRehearsal" use:enhance={save.submit()}>
		<input type="hidden" name="open" value={open ? '' : 'on'} />
		<span class="state" class:on={open} role="status"><Icon name="globe" size={16} />{open ? t.concert.openRehearsal.on : t.concert.openRehearsal.off}</span>
		<button class="btn small secondary" disabled={save.busy}>{open ? t.concert.openRehearsal.close : t.concert.openRehearsal.open}</button>
	</form>
	<p class="ui-hint">{open ? t.concert.openRehearsal.hintOn : t.concert.openRehearsal.hint}</p>
	{#if result?.openRehearsalError}<p class="msg error" role="alert">{result.openRehearsalError}</p>{/if}
</Section>

<style>
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		margin: 0 0 var(--space-3);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
	}

	.state {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.state.on {
		color: var(--text);
		font-weight: 600;
	}

	.state.on :global(svg) {
		color: var(--ok);
	}

	p {
		margin: 0 0 var(--space-3);
	}
</style>
