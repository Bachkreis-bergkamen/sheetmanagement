<script lang="ts">
	import { enhance } from '$app/forms';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import type { PieceData } from './types.ts';

	/** The card's foot: the member's own parts first, as the one strong action, then the piece's few tools. */
	let {
		data,
		onopen,
		onlisten
	}: {
		data: PieceData;
		/** A part was tapped; offline this opens the copy kept on the device. */
		onopen: (event: MouseEvent, part: { id: string; label: string }) => void;
		/** To the Hörbeispiele, which are under another tab. */
		onlisten: () => void;
	} = $props();

	const piece = $derived(data.piece);
	/** The member's own parts (#216), one tap from the top. */
	const mine = $derived(data.mine.filter((part) => part.status !== 'missing'));

	const listens = $derived(piece.recordings.length > 0 || piece.audio.length > 0);
	/** "Bearbeiten" opens the entries, or the sheet music for whoever looks after that alone. */
	const edit = $derived(data.canEdit ? 'bearbeiten' : data.canManageMusic || data.canAssign ? 'noten' : null);
</script>

{#if mine.length || listens || edit || data.again}
	<!-- The card's foot: the member's own parts first, as the one strong action; the piece's
	     few tools after them, quiet and small, so they never compete with the part. -->
	<div class="card-actions">
		{#each mine as part (part.id)}
			{@const external = !part.url.startsWith('/')}
			<a
				class="btn part"
				class:secondary={part.shared}
				href={part.url}
				target={external ? '_blank' : undefined}
				rel={external ? 'noopener noreferrer' : undefined}
				onclick={(event) => onopen(event, part)}
			>
				<Icon name="parts" size={part.shared ? 18 : 22} />{part.shared ? t.piece.alsoPart(part.label) : t.piece.yourPart(part.label)}
			</a>
		{/each}
		<div class="tools-row">
			{#if listens}<button class="btn ghost small" type="button" onclick={onlisten}><Icon name="headphones" size={18} />{t.piece.listen}</button>{/if}
			{#if data.again}
				<form method="POST" action="?/again" use:enhance={() => async ({ update }) => update({ reset: false })}>
					<button class="btn ghost small again" class:mine={data.again.mine} aria-pressed={data.again.mine} title={t.piece.againHint}>
						<Icon name="heart" size={18} />{t.piece.again}
						{#if data.again.votes}<span class="votes" title={t.wishes.votes(data.again.votes)}>{data.again.votes}</span>{/if}
					</button>
				</form>
			{/if}
			{#if edit}<a class="btn ghost small" href="/stuecke/{encodeURIComponent(piece.id)}/{edit}"><Icon name="edit" size={18} />{t.piece.editShort}</a>{/if}
		</div>
	</div>
{/if}

<style>
	/* The card's foot: the member's parts as full buttons, then the piece's tools small and quiet. */
	.card-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-top: 1px solid var(--hairline);
	}

	/* What most came for: larger than any other button on the page, on a phone as wide as the card. */
	.part:not(.secondary) {
		min-height: 52px;
		padding-inline: var(--space-5);
		font-size: var(--text-md);
	}

	@media (max-width: 559px) {
		.part {
			width: 100%;
		}
	}

	.tools-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin-left: auto;
	}

	/* With no part of one's own the tools start on the left. */
	.card-actions > .tools-row:first-child {
		margin-left: 0;
	}

	/* On a phone the tools share one row evenly, each icon over its word. */
	@media (max-width: 559px) {
		.tools-row {
			display: grid;
			grid-auto-columns: minmax(0, 1fr);
			grid-auto-flow: column;
			width: 100%;
			margin-left: 0;
		}

		.tools-row .btn {
			position: relative;
			flex-direction: column;
			justify-content: center;
			gap: 2px;
			width: 100%;
			height: auto;
			min-height: 54px;
			padding: var(--space-1);
			border-radius: var(--radius-m);
		}

		.again .votes {
			position: absolute;
			top: 4px;
			left: calc(50% + 14px);
		}
	}

	.tools-row .btn {
		border-color: transparent;
		color: var(--text-muted);
	}

	.tools-row .btn:hover {
		color: var(--text);
	}

	.tools-row .btn :global(svg) {
		color: var(--accent);
	}

	.tools-row .again.mine {
		background: var(--accent-soft);
		color: var(--accent);
	}

	.again .votes {
		font-weight: 700;
	}
</style>
