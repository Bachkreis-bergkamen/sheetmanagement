<script lang="ts">
	import type { DrillData } from '#lib/practice/drills/progress.ts';
	import { PROFILE_IDS, type InstrumentProfile, type ProfileId } from '#lib/practice/drills/instruments.ts';
	import { UNLOCK_AT, type ClefStep } from '#lib/practice/drills/levels.ts';
	import { canGrow } from '#lib/practice/drills/reach.ts';
	import { CLEFS, type Clef } from '#lib/practice/drills/theory.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';

	/** What is set once and then left alone: instrument, clef, sound and range, how it works, and starting over. */
	let {
		instrument,
		others,
		prof,
		clefs,
		chosenClef,
		ladder,
		sound,
		reach,
		onsetting,
		onreach,
		onplacement,
		onreset
	}: {
		instrument: ProfileId;
		/** The member's other instruments. */
		others: ProfileId[];
		prof: InstrumentProfile;
		clefs: Clef[];
		/** One clef chosen by hand; null: all the instrument's open ones. */
		chosenClef: Clef | null;
		ladder: ClefStep[];
		sound: boolean;
		/** The player's range in words; `measured` once they took the test. */
		reach: { low: string; high: string; measured: boolean };
		onsetting: (change: Partial<DrillData['settings']>) => void;
		/** Starts the range test. */
		onreach: () => void;
		/** Starts the placement test; undefined while it is offered further up. */
		onplacement?: () => void;
		/** Deletes the progress; undefined while there is none. */
		onreset?: () => void;
	} = $props();

	const tx = t.drills;
	/** The clefs still to come; none to show with a single clef, or both at once (piano). */
	const steps = $derived(prof.clefs.length > 1 && !prof.together ? ladder : []);
</script>

<div class="parts">
	<div class="fields">
		<label class="field">
			{tx.instrument}
			<select
				value={instrument}
				onchange={(event) => onsetting({ instrument: event.currentTarget.value as ProfileId, clef: undefined, announced: event.currentTarget.value })}
			>
				{#each PROFILE_IDS as id (id)}<option value={id}>{tx.instruments[id]}</option>{/each}
			</select>
		</label>
		<label class="field">
			{tx.clef}
			<select value={chosenClef ?? ''} onchange={(event) => onsetting({ clef: (event.currentTarget.value || undefined) as Clef | undefined })}>
				<option value="">{tx.clefAuto(clefs.map((clef) => tx.clefs[clef]).join(', '))}</option>
				{#each CLEFS as each (each)}<option value={each}>{tx.clefs[each]}</option>{/each}
			</select>
		</label>
		<label class="check">
			<input type="checkbox" checked={sound} onchange={(event) => onsetting({ sound: event.currentTarget.checked })} />
			{tx.sound}
		</label>
	</div>
	<p class="ui-hint">
		{tx.changeHint(prof.clefs.length > 1)}
		{#if others.length}{tx.chosenOthers(others.map((id) => tx.instruments[id]).join(', '))}{/if}
	</p>
	{#if steps.length && !chosenClef}
		<ol class="ladder" aria-label={tx.ladder}>
			{#each steps as step, i (step.clef)}
				<li class:open={step.open}>
					<Icon name={step.open ? 'check' : 'clock'} size={16} />
					{#if step.open}
						<span>{tx.clefs[step.clef]}</span>
					{:else}
						<span>{tx.clefLocked(tx.clefs[step.clef], tx.clefs[steps[i - 1].clef], Math.min(steps[i - 1].mastered, UNLOCK_AT), UNLOCK_AT)}</span>
					{/if}
				</li>
			{/each}
		</ol>
	{/if}
	{#if canGrow(instrument)}<p class="ui-hint">{tx.reach.label(reach.low, reach.high)}</p>{/if}
	<div class="row">
		{#if canGrow(instrument)}
			<button type="button" class="btn ghost small" onclick={onreach}><Icon name="gauge" size={16} />{reach.measured ? tx.reach.again : tx.reach.title}</button>
		{/if}
		{#if onplacement}
			<button type="button" class="btn ghost small" onclick={onplacement}><Icon name="flag" size={16} />{tx.placement.again}</button>
		{/if}
		{#if onreset}
			<button type="button" class="btn ghost small" onclick={onreset}><Icon name="trash" size={16} />{tx.reset}</button>
		{/if}
	</div>

	<details class="ui-disclosure">
		<summary>{tx.how}</summary>
		<ul class="how">
			{#each tx.howItems as item (item)}<li>{item}</li>{/each}
		</ul>
	</details>
	<p class="private ui-hint"><Icon name="shield" size={16} />{tx.private}</p>
</div>

<style>
	.parts {
		display: grid;
		gap: var(--space-3);
	}

	.fields {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3) var(--space-4);
	}

	select {
		min-width: 12rem;
	}

	.check {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
	}

	.ladder {
		display: grid;
		gap: var(--space-1);
		padding: 0;
		list-style: none;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.ladder li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.ladder li.open {
		color: var(--ok);
		font-weight: 600;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.how {
		display: grid;
		gap: var(--space-2);
		padding-left: var(--space-5);
		color: var(--text-muted);
	}

	.private {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
</style>
