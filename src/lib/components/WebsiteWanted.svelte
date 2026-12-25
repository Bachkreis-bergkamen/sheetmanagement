<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from './Icon.svelte';

	/** The open seats the website asks for ("Gerade suchen wir besonders"), ticked per orchestra. */
	let {
		wanted,
		saved
	}: {
		wanted: { orchestras: { orchestra: string; instruments: { name: string; label: string; on: boolean }[] }[]; ask: boolean };
		saved: boolean;
	} = $props();
	const w = t.website.wanted;
	const saving = new FormState();
	const confirming = new FormState();
	const now = $derived(
		wanted.orchestras.flatMap(({ orchestra, instruments }) => {
			const on = instruments.filter((instrument) => instrument.on).map(({ label }) => label);
			return on.length ? [`${orchestra}: ${on.join(', ')}`] : [];
		})
	);
</script>

<section class="ui-card wanted" aria-labelledby="wanted-title">
	{#if wanted.ask}
		<form class="msg info ask" method="POST" action="?/confirmWanted" use:enhance={confirming.submit()}>
			<span>{w.ask}</span>
			<button class="btn small" disabled={confirming.busy}>{w.confirm}</button>
		</form>
	{/if}
	<details class="ui-disclosure" open={saved}>
		<summary><Icon name="users" size={16} /><strong id="wanted-title">{w.title}</strong><span class="state">{now.join(' · ') || w.none}</span></summary>
		<form method="POST" action="?/wanted" use:enhance={saving.submit()}>
			<p class="ui-hint">{w.hint}</p>
			{#each wanted.orchestras as { orchestra, instruments } (orchestra)}
				<fieldset>
					<legend>{orchestra}</legend>
					{#each instruments as { name, label, on } (name)}
						<label><input type="checkbox" name="seat" value="{orchestra}:{name}" checked={on} />{label}</label>
					{/each}
				</fieldset>
			{/each}
			<div class="actions">
				<button class="btn secondary" disabled={saving.busy}>{w.save}</button>
				{#if saved}<span class="saved" role="status"><Icon name="check" size={16} />{t.website.saved}</span>{/if}
			</div>
		</form>
	</details>
</section>

<style>
	.wanted {
		margin-bottom: var(--space-4);
	}

	.ask {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		margin-bottom: var(--space-3);
	}

	.state {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	details form {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}

	details p {
		margin: 0;
	}

	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-4);
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
	}

	legend {
		padding: 0 var(--space-1);
		font-weight: 600;
	}

	label {
		display: inline-flex;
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
