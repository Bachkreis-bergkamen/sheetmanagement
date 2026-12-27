<script lang="ts">
	import { splitList } from '#lib/repertoire/lists.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { arriving } from '#lib/arriving.svelte.ts';
	import type { Piece, PieceData } from './types.ts';

	/** The piece's entries, a line each, with the credit of the picture on its cover, and a medley's songs. */
	let {
		piece,
		editing,
		picture
	}: {
		piece: Piece;
		/** When the entries were last checked matters only to those who keep them. */
		editing: boolean;
		/** The cover's picture, which may come after the page. */
		picture: PieceData['banner']['picture'];
	} = $props();

	const info = $derived(
		(Object.keys(t.piece.info) as (keyof typeof t.piece.info)[])
			.filter((key) => key !== 'notes' && key !== 'duration' && (editing || key !== 'reviewedAt'))
			.map((key) => ({ key, label: t.piece.info[key], value: piece.info[key] }))
			.filter((item) => item.value)
	);
	const cover = arriving(
		() => picture,
		() => piece.id
	);
	const credit = $derived.by(() => {
		const { film, portrait } = cover.value ?? {};
		if (film) return { href: film.source, text: film.kind === 'icon' ? t.piece.iconCredit : t.piece.portraitCredit };
		return portrait ? { href: portrait.source, text: t.piece.pictureCredit(portrait.author, portrait.licence) } : null;
	});

</script>

{#if info.length || piece.contents.length || credit}
	<dl class="details" aria-label={t.piece.details}>
		{#each info as item (item.key)}
			<div class="detail">
				<dt>{item.label}</dt>
				<dd>{item.value}</dd>
			</div>
		{/each}
		{#if piece.contents.length}
			<!-- A medley's songs as one flowing line across the card; each composer links to all of their works. -->
			<div class="detail songs">
				<dt>
					{t.piece.contents}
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
		{#if credit}
			<!-- Author and licence of the picture: free licences ask for them. -->
			<div class="detail">
				<dt>{t.piece.picture}</dt>
				<dd class="credit"><a href={credit.href} target="_blank" rel="noopener noreferrer">{credit.text}</a></dd>
			</div>
		{/if}
	</dl>
{/if}

<style>
	/* Label and value, a line each, the values under one another. */
	.details {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-4) 0;
	}

	.detail {
		display: grid;
		grid-template-columns: 7.5rem minmax(0, 1fr);
		gap: var(--space-3);
	}

	.detail dt {
		color: var(--text-muted);
	}

	.detail dd {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.detail .credit {
		color: var(--text-muted);
		font-weight: 400;
	}

	.credit a {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* A medley's songs: a block across the whole card, the songs flowing in one paragraph with
	   dots between them, each composer quieter after its title. */
	.detail.songs {
		grid-template-columns: minmax(0, 1fr);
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
