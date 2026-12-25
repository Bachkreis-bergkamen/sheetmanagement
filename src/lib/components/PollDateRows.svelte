<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Icon from './Icon.svelte';

	/**
	 * The dates a new poll offers, as rows to add and remove, read by datesFromForm: three empty
	 * ones to begin with. `single` leaves out the last day, for what never spans several.
	 */
	let { hint = t.polls.fields.datesHint, min, single = false }: { hint?: string; min?: string; single?: boolean } = $props();

	let rows = $state([{ key: 1 }, { key: 2 }, { key: 3 }]);
	let next = 4;
</script>

<fieldset>
	<legend>{t.polls.fields.dates}</legend>
	<p class="hint">{hint}</p>
	{#each rows as row, i (row.key)}
		<div class="date-row" class:single>
			<!-- The first row says what the fields are; the others only to screen readers. -->
			<label class="field"><span class:sr-only={i > 0}>{t.polls.fields.date}</span><input type="date" name="date" {min} /></label>
			{#if !single}<label class="field"><span class:sr-only={i > 0}>{t.polls.fields.until}</span><input type="date" name="until" {min} /></label>{/if}
			<label class="field"><span class:sr-only={i > 0}>{t.polls.fields.start}</span><input type="time" name="start" step="900" /></label>
			<label class="field"><span class:sr-only={i > 0}>{t.polls.fields.end}</span><input type="time" name="end" step="900" /></label>
			{#if rows.length > 2}
				<button type="button" class="remove" aria-label={t.polls.fields.removeDate} title={t.polls.fields.removeDate} onclick={() => rows.splice(i, 1)}>
					<Icon name="x" size={16} />
				</button>
			{/if}
		</div>
	{/each}
	<button type="button" class="add" onclick={() => rows.push({ key: next++ })}><Icon name="plus" size={16} />{t.polls.fields.addDate}</button>
</fieldset>

<style>
	fieldset {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.hint {
		margin: 0 0 var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.date-row {
		display: grid;
		grid-template-columns: minmax(140px, 2fr) minmax(140px, 2fr) minmax(96px, 1fr) minmax(96px, 1fr) 40px;
		align-items: end;
		gap: var(--space-2);
	}

	.remove,
	.add {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		border: 0;
		background: none;
		color: var(--text-muted);
		font: inherit;
		cursor: pointer;
	}

	.remove {
		justify-content: center;
		width: 40px;
		height: 40px;
		border-radius: var(--radius-control);
	}

	.remove:hover {
		background: color-mix(in oklab, var(--danger) 12%, transparent);
		color: var(--danger);
	}

	.add {
		justify-self: start;
		padding: var(--space-1) 0;
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.single {
		grid-template-columns: minmax(140px, 2fr) minmax(96px, 1fr) minmax(96px, 1fr) 40px;
	}

	/* On a phone: the days on one line, the times and the remove button below. */
	@media (max-width: 720px) {
		.date-row {
			grid-template-columns: 1fr 1fr 40px;
			padding-bottom: var(--space-2);
			border-bottom: 1px solid var(--hairline);
		}

		.date-row .field:nth-child(2) {
			grid-column: 2 / -1;
		}

		/* Each row is a new pair of days, so its labels show again. */
		.date-row .field :global(.sr-only) {
			position: static;
			width: auto;
			height: auto;
			margin: 0;
			clip-path: none;
		}

		/* One day only: it has the first line, its times and the button the second. */
		.single {
			grid-template-columns: 1fr 1fr 40px;
		}

		.single .field:nth-child(1) {
			grid-column: 1 / -1;
		}

		.single .field:nth-child(2) {
			grid-column: auto;
		}
	}
</style>
