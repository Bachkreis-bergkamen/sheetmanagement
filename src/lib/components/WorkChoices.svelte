<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { pieceArt } from '#lib/music/piece-art.ts';
	import type { WorkCandidate } from '#lib/music/wikidata.ts';
	import Icon from './Icon.svelte';
	import PieceArt from './PieceArt.svelte';

	/** The works a title may mean, to pick one; `none` is the way on when it is none of them. */
	let { works, pick, none, noneLabel, busy = false }: { works: WorkCandidate[]; pick: (work: WorkCandidate) => void; none?: () => void; noneLabel?: string; busy?: boolean } = $props();
</script>

<ul class="ui-list" aria-label={t.suggest.whichWork}>
	{#each works as work (work.id)}
		<li>
			<button type="button" onclick={() => pick(work)} disabled={busy}>
				<!-- "Filmmusik von …": the description says what kind of work it is. -->
				<span class="art"><PieceArt art={pieceArt({ title: work.label, genre: work.description })} /></span>
				<span class="main">
					<strong>{work.label}</strong>
					{#if work.description}<span class="ui-hint">{work.description}</span>{/if}
				</span>
				<Icon name="chevron" size={18} />
			</button>
		</li>
	{/each}
	{#if none}
		<li>
			<button type="button" onclick={none} disabled={busy}>
				<span class="art plain"><Icon name="edit" size={20} /></span>
				<span class="main">{noneLabel}</span>
				<Icon name="chevron" size={18} />
			</button>
		</li>
	{/if}
</ul>

<style>
	button {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: 64px;
		padding: var(--space-2) var(--space-4) var(--space-2) var(--space-2);
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background var(--fast) var(--ease);
	}

	button:hover {
		background: var(--surface-2);
	}

	button:disabled {
		cursor: progress;
	}

	button > :global(svg) {
		flex: none;
		color: var(--text-muted);
	}

	.art {
		display: grid;
		place-items: center;
		flex: none;
		width: 48px;
		height: 48px;
		padding: 7px;
		border-radius: var(--radius-control);
		background: linear-gradient(115deg, var(--hero-from) 35%, var(--hero-to));
		color: var(--hero-ink);
	}

	.art.plain {
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.main {
		display: grid;
		gap: 2px;
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
