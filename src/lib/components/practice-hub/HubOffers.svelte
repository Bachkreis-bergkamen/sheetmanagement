<script lang="ts">
	import type { InstrumentProfile, ProfileId } from '#lib/practice/drills/instruments.ts';
	import type { PlacementResult } from '#lib/practice/drills/placement.ts';
	import type { DrillData } from '#lib/practice/drills/progress.ts';
	import { MAX_LEVEL } from '#lib/practice/drills/sight.ts';
	import type { Clef } from '#lib/practice/drills/theory.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';

	/** What's said once above the drills: the instrument chosen for the member, the placement test and how it went. */
	let {
		announceInstrument,
		offerPlacement,
		placed,
		own,
		instrument,
		others,
		prof,
		clefs,
		onsetting,
		onchange,
		onplacement,
		onclose
	}: {
		announceInstrument: boolean;
		offerPlacement: boolean;
		/** The placement test just taken. */
		placed: PlacementResult | null;
		/** The member's own instrument from "Mitglieder"; "treble" when there's none the drills know. */
		own: ProfileId;
		instrument: ProfileId;
		/** Their other instruments. */
		others: ProfileId[];
		prof: InstrumentProfile;
		clefs: Clef[];
		onsetting: (change: Partial<DrillData['settings']>) => void;
		/** Opens the settings, where the instrument is chosen. */
		onchange: () => void;
		/** Starts the placement test. */
		onplacement: () => void;
		/** Closes its result. */
		onclose: () => void;
	} = $props();

	const tx = t.drills;
	function change() {
		onsetting({ announced: instrument });
		onchange();
	}
</script>

{#if announceInstrument || offerPlacement}
	<!-- One question with two answers; the instrument is a line below it (#626). -->
	<section class="ui-card chosen" aria-labelledby="chosen-title">
		{#if offerPlacement}
			<h2 id="chosen-title"><Icon name="flag" size={18} />{tx.placement.offer}</h2>
			<p class="lead">{tx.placement.offerLead}</p>
			<div class="row">
				<button type="button" class="btn secondary" onclick={onplacement}>{tx.placement.start}</button>
				<button type="button" class="btn ghost" onclick={() => onsetting({ placed: 'skipped', announced: instrument })}>{tx.placement.skip}</button>
			</div>
			{#if announceInstrument}
				<p class="lead">
					{own === 'treble' ? `${tx.chosenNone}. ${tx.chosenNoneLead}` : tx.chosen(tx.instruments[instrument])}
					<button type="button" class="link" onclick={change}>{tx.changeInstrument}</button>
				</p>
			{/if}
		{:else}
			<h2 id="chosen-title"><Icon name="music" size={18} />{own === 'treble' ? tx.chosenNone : tx.chosen(tx.instruments[instrument])}</h2>
			<p class="lead">
				{own === 'treble' ? tx.chosenNoneLead : tx.chosenLead(clefs.map((clef) => tx.clefs[clef]).join(', '), prof.clefs.length > 1)}
				{#if others.length}{' '}{tx.chosenOthers(others.map((id) => tx.instruments[id]).join(', '))}{/if}
			</p>
			<div class="row">
				<button type="button" class="btn secondary" onclick={() => onsetting({ announced: instrument })}>{tx.chosenOk}</button>
				<button type="button" class="btn ghost" onclick={change}>{tx.changeInstrument}</button>
			</div>
		{/if}
	</section>
{/if}

{#if placed}
	<section class="ui-card placement" aria-labelledby="placed-title" role="status">
		<h2 id="placed-title"><Icon name="check" size={18} />{tx.placement.done}</h2>
		<ul class="found">
			{#each placed.skills as { skill, passed } (skill.kind === 'notes' ? skill.clef : skill.kind)}
				<li>
					<strong>{skill.kind === 'notes' ? tx.clefs[skill.clef] : skill.kind === 'keys' ? tx.kinds.keys.title : tx.kinds.ear.title}:</strong>
					{passed ? tx.placement.bands[skill.kind][passed - 1] : tx.placement.fromStart}
				</li>
			{/each}
			<li><strong>{tx.kinds.sight.title}:</strong> {tx.level(placed.sightLevel, MAX_LEVEL)}</li>
		</ul>
		<p class="lead">{tx.placement.after}</p>
		<button type="button" class="btn ghost small" onclick={onclose}>{tx.placement.close}</button>
	</section>
{/if}

<style>
	/* Offers above the progress: a soft tint, not a stripe. */
	.chosen,
	.placement {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-5);
		background: color-mix(in oklab, var(--accent-soft) 60%, var(--surface));
	}

	/* On the tint, a tinted button would leave its words too little contrast. */
	.row .btn.secondary {
		background: var(--surface);
	}

	.chosen h2,
	.placement h2 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-lg);
	}

	.placement .btn.small {
		justify-self: start;
	}

	.found {
		display: grid;
		gap: var(--space-1);
		padding: 0;
		list-style: none;
		font-size: var(--text-sm);
	}

	.lead {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.link {
		min-height: var(--tap);
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 0.2em;
		cursor: pointer;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
