<script lang="ts">
	import { splitList } from '#lib/repertoire/lists.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon, { type IconName } from '../Icon.svelte';
	import type { Piece } from './types.ts';

	/** The piece's facts under the banner, each with its icon, and a medley's songs. The note reads as a line of its own, elsewhere. */
	let {
		piece,
		editing
	}: {
		piece: Piece;
		/** When the entries were last checked matters only to those who keep them. */
		editing: boolean;
	} = $props();

	const FACT_ICONS: Record<Exclude<keyof typeof t.piece.info, 'notes'>, IconName> = {
		duration: 'clock',
		publisher: 'book',
		arranger: 'user',
		genre: 'tag',
		difficulty: 'gauge',
		reviewedAt: 'check'
	};
	const info = $derived(
		(Object.keys(t.piece.info) as (keyof typeof t.piece.info)[])
			.filter((key) => key !== 'notes' && (editing || key !== 'reviewedAt'))
			.map((key) => ({ key, label: t.piece.info[key], value: piece.info[key], icon: FACT_ICONS[key as keyof typeof FACT_ICONS] }))
			.filter((item) => item.value)
	);

</script>

{#if info.length || piece.contents.length}
	<dl class="details" aria-label={t.piece.details}>
		{#each info as item (item.key)}
			<!-- The icon belongs to the label, so the list keeps only labels and values (for screen readers). -->
			<div class="detail">
				<dt><span class="detail-icon" aria-hidden="true"><Icon name={item.icon} size={16} /></span>{item.label}</dt>
				<dd>{item.value}</dd>
			</div>
		{/each}
		{#if piece.contents.length}
			<!-- A medley's songs as one flowing line across the card; each composer links to all of their works. -->
			<div class="detail songs">
				<dt>
					<span class="detail-icon" aria-hidden="true"><Icon name="music" size={18} /></span>{t.piece.contents}
					<span class="count">{t.piece.contentsCount(piece.contents.length)}</span>
				</dt>
				<dd>
					<ol>
						{#each piece.contents as song, i (i)}
							<li>
								<!-- A no-break space: the composer stays with the title's last word. -->
								{song.title}{#if song.composer}&nbsp;<span class="song-by">{#each splitList(song.composer) as name, j (name)}{#if j}{', '}{/if}<a href="/stuecke?komponist={encodeURIComponent(name)}" title={t.piece.allBy(name)}>{name}</a>{/each}</span>{/if}
							</li>
						{/each}
					</ol>
				</dd>
			</div>
		{/if}
	</dl>
{/if}

<style>
	/* The facts as one quiet line under the banner, each value after its label. */
	.details {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-5);
		margin: 0;
		padding: var(--space-3) var(--space-5);
	}

	.detail {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.detail dt {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.detail-icon {
		display: grid;
		color: var(--accent);
	}

	.detail dd {
		margin: 0;
		font-size: var(--text-md);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	/* A medley's songs: a block across the whole card, the songs flowing in one paragraph with
	   dots between them, each composer quieter after its title. */
	.detail.songs {
		display: grid;
		flex-basis: 100%;
		gap: 2px;
	}

	.songs .count {
		color: var(--text-muted);
		font-size: var(--text-xs);
		margin-left: var(--space-1);
		font-weight: 500;
		letter-spacing: normal;
		text-transform: none;
	}

	.songs ol {
		display: inline;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.songs li {
		display: inline;
	}

	/* An eighth note between the songs, quiet in the accent colour; it ends a line, never starts one. */
	.songs li:not(:last-child)::after {
		content: '\00a0\266a  ';
		color: color-mix(in oklab, var(--accent) 70%, transparent);
		padding-inline: 0.45em;
		font-weight: 400;
	}

	.song-by {
		white-space: nowrap;
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.song-by a {
		color: inherit;
		text-decoration: underline;
		text-decoration-color: color-mix(in oklab, currentColor 35%, transparent);
		text-underline-offset: 3px;
	}

	.song-by a:hover {
		color: var(--accent);
	}
</style>
