<script lang="ts">
	import { splitList } from '#lib/repertoire/lists.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon, { type IconName } from '../Icon.svelte';
	import type { Piece } from './types.ts';

	/** The piece's facts under the banner, each with its icon, and a medley's songs. The note reads as a line of its own, elsewhere. */
	let { piece }: { piece: Piece } = $props();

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
			.filter((key) => key !== 'notes')
			.map((key) => ({ key, label: t.piece.info[key], value: piece.info[key], icon: FACT_ICONS[key as keyof typeof FACT_ICONS] }))
			.filter((item) => item.value)
	);

</script>

{#if info.length || piece.contents.length}
	<dl class="details" aria-label={t.piece.details}>
		{#each info as item (item.key)}
			<!-- The icon belongs to the label, so the list keeps only labels and values (for screen readers). -->
			<div class="detail">
				<dt><span class="detail-icon" aria-hidden="true"><Icon name={item.icon} size={18} /></span>{item.label}</dt>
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
	/* The facts under the banner, a cell each with hairlines between them, like the parts below. */
	/* Cells grow to fill their row, so a last row with fewer facts spans the whole width too. */
	.details {
		display: flex;
		flex-wrap: wrap;
		margin: 0;
	}

	.detail {
		position: relative;
		display: grid;
		/* Two to a row even on a phone, so the facts stay a short block. */
		flex: 1 1 150px;
		align-content: center;
		gap: 1px;
		min-width: 0;
		min-height: 64px;
		padding: var(--space-3) var(--space-4) var(--space-3) calc(var(--space-4) + 36px + var(--space-3));
		box-shadow:
			0 1px 0 var(--hairline),
			1px 0 0 var(--hairline);
	}

	.detail-icon {
		position: absolute;
		top: 50%;
		left: var(--space-4);
		transform: translateY(-50%);
		display: grid;
		place-items: center;
		flex: none;
		width: 36px;
		height: 36px;
		border-radius: var(--radius-control);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.detail dt {
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 650;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}

	.detail dd {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	/* A medley's songs: a cell across the whole card, the songs flowing in one paragraph with
	   dots between them, each composer quieter after its title. */
	.detail.songs {
		flex-basis: 100%;
		align-content: start;
	}

	.detail.songs .detail-icon {
		top: var(--space-3);
		transform: none;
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
