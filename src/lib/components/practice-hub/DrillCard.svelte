<script lang="ts">
	import type { CardState } from '#lib/practice/drills/progression.ts';
	import type { summary } from '#lib/practice/drills/scheduler.ts';
	import type { Melody } from '#lib/practice/drills/sight.ts';
	import type { Clef } from '#lib/practice/drills/theory.ts';
	import { PREVIEW, previewClef, previewNotes, type Kind } from '#lib/practice/hub/hub.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Conductor from '../Conductor.svelte';
	import DrillStaff from '../DrillStaff.svelte';
	import Icon, { type IconName } from '../Icon.svelte';
	import RhythmStaff from '../RhythmStaff.svelte';
	import SightStaff from '../SightStaff.svelte';
	import Meter from './Meter.svelte';

	/** One drill of the Übebereich: its music on a sheet of its own, then what it is and where the member stands. */
	let {
		kind,
		icon,
		card,
		stand,
		level,
		fresh,
		clef,
		melody,
		ready,
		onstart
	}: {
		kind: Kind;
		icon: IconName;
		/** Whether it's open, and what it still needs. */
		card: CardState;
		stand: ReturnType<typeof summary>;
		/** Reading at sight and joining in go by levels instead of cards. */
		level?: { at: number; of: number };
		/** Open, and never tried yet. */
		fresh: boolean;
		clef: Clef;
		/** The melody on its sheet, for the drills read at sight. */
		melody?: Melody | null;
		/** The progress is loaded. */
		ready: boolean;
		onstart: () => void;
	} = $props();

	const tx = t.drills;
</script>

<li class="ui-card kind" class:locked={!card.open}>
	<!-- The drill's music on its own sheet; still locked, it shows dimmed with a small lock. -->
	<div class="preview" aria-hidden="true">
		{#if kind === 'rhythm'}
			<RhythmStaff pattern="4 2 2 6 2" label="" />
		{:else if kind === 'pulse'}
			<Conductor meter={4} start={null} beatMs={600} />
		{:else if melody}
			<SightStaff {melody} preview label="" />
		{:else}
			<DrillStaff
				clef={previewClef(kind, clef)}
				fifths={PREVIEW[kind].fifths ?? 0}
				notes={previewNotes(kind, clef)}
				together={PREVIEW[kind].together}
				spacing={kind === 'scale' ? 30 : 46}
				label=""
			/>
		{/if}
		{#if !card.open}<span class="lock-badge"><Icon name="lock" size={16} /></span>{/if}
	</div>
	<div class="body">
		<h3>
			<Icon name={icon} size={18} />{tx.kinds[kind].title}{#if !card.open}<span class="sr-only">, {tx.locked}</span>{/if}
			{#if card.open && fresh}<span class="new">{tx.new}</span>{/if}
		</h3>
		<p class="lead">{tx.kinds[kind].lead}</p>
		{#if !card.open}
			<p class="hint">{tx.lockedUntil}</p>
			<ul class="needs">
				{#each card.needs as need (need.of)}
					<li>
						<span>{tx.need(need.of, need.count, need.have)}</span>
						<Meter share={need.have / need.count} />
					</li>
				{/each}
			</ul>
		{:else if level}
			<p class="hint">{tx.level(level.at, level.of)}</p>
			<Meter share={level.at / level.of} />
			<button type="button" class="btn" disabled={!ready} onclick={onstart}>{tx.start}</button>
		{:else if !stand.total}
			<p class="hint">{tx.noPlay}</p>
		{:else}
			<p class="hint">
				{#if !ready}…{:else if stand.seen}{tx.mastered(stand.mastered, stand.total)}{#if stand.due}{' '}· {tx.due(stand.due)}{/if}{#if stand.known}{' '}· {tx.known(stand.known)}{/if}{:else}{tx.fresh}{/if}
			</p>
			<Meter share={stand.mastered / stand.total} />
			<button type="button" class="btn" disabled={!ready} onclick={onstart}>{tx.start}</button>
		{/if}
	</div>
</li>

<style>
	/* A drill: its music on a sheet of its own, then what it is and where you stand. */
	.kind {
		display: grid;
		grid-template-rows: auto 1fr;
		gap: var(--space-3);
		padding: var(--space-3);
	}

	.preview {
		position: relative;
		display: grid;
		align-items: center;
		height: 112px;
		padding: 0 var(--space-3);
		border-radius: var(--radius-m);
		background: var(--bg);
		color: var(--text);
		overflow: hidden;
	}

	.preview :global(svg) {
		max-height: 104px;
	}

	.preview :global(.conductor) {
		width: 100%;
		max-width: 130px;
		margin-inline: auto;
	}

	.body {
		display: grid;
		grid-template-rows: auto auto 1fr auto auto auto;
		gap: var(--space-2);
		padding: 0 var(--space-1) var(--space-1);
	}

	.kind h3 {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-lg);
	}

	.kind .btn {
		justify-self: start;
		min-width: 6rem;
		margin-top: var(--space-1);
	}

	/* Still locked: the music shows, faint, with a small lock on its sheet. */
	.kind.locked {
		background: var(--surface-2);
		box-shadow: none;
	}

	.kind.locked .preview {
		background: color-mix(in oklab, var(--surface) 55%, var(--surface-2));
	}

	.kind.locked .preview :global(svg) {
		opacity: 0.32;
	}

	.lock-badge {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: var(--surface);
		color: var(--text-muted);
		box-shadow: inset 0 0 0 1px var(--hairline);
	}

	.kind.locked h3 {
		color: var(--text-muted);
	}

	.new {
		padding: 1px var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-2xs);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.lead,
	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.needs {
		display: grid;
		gap: var(--space-2);
		padding: 0;
		list-style: none;
		font-size: var(--text-sm);
	}

	.needs li {
		display: grid;
		gap: var(--space-1);
	}

	.needs :global(.meter) {
		background: var(--hairline);
	}

	@media (max-width: 560px) {
		.kind {
			grid-template-columns: 118px 1fr;
			grid-template-rows: auto;
			align-items: start;
		}

		.preview {
			height: 104px;
			padding: 0 var(--space-1);
		}

		.preview :global(svg) {
			max-height: 100px;
		}

		.lock-badge {
			top: var(--space-1);
			right: var(--space-1);
			width: 26px;
			height: 26px;
		}

		.body {
			grid-template-rows: none;
			padding: 0;
		}

		.kind h3 {
			font-size: var(--text-base);
		}
	}
</style>
