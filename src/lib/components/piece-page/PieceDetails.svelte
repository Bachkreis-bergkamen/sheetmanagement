<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { arriving } from '#lib/arriving.svelte.ts';
	import type { Piece, PieceData } from './types.ts';

	/** The piece's entries, a line each, with the credit of the picture on its cover. A medley's songs stand in the banner. */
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

{#if info.length || credit}
	<dl class="details" aria-label={t.piece.details}>
		{#each info as item (item.key)}
			<div class="detail">
				<dt>{item.label}</dt>
				<dd>{item.value}</dd>
			</div>
		{/each}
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
</style>
