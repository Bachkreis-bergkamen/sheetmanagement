<script lang="ts">
	import { enhance } from '$app/forms';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import type { PieceData } from './types.ts';

	/** The card's foot: the member's own parts first, as the one strong action, then the piece's few tools. */
	let {
		data,
		canReport,
		reporting = $bindable(),
		onopen
	}: {
		data: PieceData;
		canReport: boolean;
		/** The form for a problem with the sheet music is open. */
		reporting: boolean;
		/** A part was tapped; offline this opens the copy kept on the device. */
		onopen: (event: MouseEvent, part: { id: string; label: string }) => void;
	} = $props();

	const piece = $derived(data.piece);
	/** The member's own parts (#216), one tap from the top. */
	const mine = $derived(data.mine.filter((part) => part.status !== 'missing'));

	const tiles = $derived(
		[
			piece.folderUrl && { href: piece.folderUrl, icon: 'folder' as const, label: t.piece.folder, external: true },
			// The Hörbeispiele (links and audio files) play in their card beside the parts; the tile leads there.
			(piece.recordings.length > 0 || piece.audio.length > 0) && {
				href: '#hoerbeispiel',
				icon: 'headphones' as const,
				label: piece.recordings.length + piece.audio.length > 1 ? t.piece.recordings : t.piece.recording,
				external: false
			},
			data.canEdit && { href: `/stuecke/${encodeURIComponent(piece.id)}/bearbeiten`, icon: 'edit' as const, label: t.piece.editShort, external: false },
			data.canPrintSet && { href: `/stuecke/${encodeURIComponent(piece.id)}/stimmensatz`, icon: 'print' as const, label: t.partSet.link, external: false }
		].filter((tile) => !!tile)
	);
</script>

{#if mine.length || tiles.length || canReport || data.again}
	<!-- The card's foot: the member's own parts first, as the one strong action; the piece's
	     few tools after them, quiet and small, so they never compete with the part. -->
	<div class="card-actions">
		{#each mine as part (part.id)}
			{@const external = !part.url.startsWith('/')}
			<a
				class="btn"
				class:secondary={part.shared}
				href={part.url}
				target={external ? '_blank' : undefined}
				rel={external ? 'noopener noreferrer' : undefined}
				onclick={(event) => onopen(event, part)}
			>
				<Icon name="parts" size={18} />{part.shared ? t.piece.alsoPart(part.label) : t.piece.yourPart(part.label)}
			</a>
		{/each}
		<div class="tools-row">
			{#each tiles as tile (tile.icon)}
				<a
					class="btn ghost small"
					href={tile.href}
					target={tile.external ? '_blank' : undefined}
					rel={tile.external ? 'noopener noreferrer nofollow' : undefined}
				>
					<Icon name={tile.icon} size={16} />{tile.label}
				</a>
			{/each}
			{#if canReport}
				<button class="btn ghost small" class:active={reporting} aria-expanded={reporting} onclick={() => (reporting = !reporting)}>
					<Icon name="flag" size={16} />{t.piece.reportShort}
				</button>
			{/if}
			{#if data.again}
				<form method="POST" action="?/again" use:enhance={() => async ({ update }) => update({ reset: false })}>
					<button class="btn ghost small again" class:mine={data.again.mine} aria-pressed={data.again.mine} title={t.piece.againHint}>
						<Icon name="heart" size={16} />{data.again.mine ? t.piece.againMine : t.piece.again}
						{#if data.again.votes}<span class="votes">{t.wishes.votes(data.again.votes)}</span>{/if}
					</button>
				</form>
			{/if}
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

	/* On a phone the tools sit in two even columns instead of a ragged wrap. */
	@media (max-width: 559px) {
		.tools-row {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			width: 100%;
			margin-left: 0;
		}

		.tools-row .btn,
		.tools-row form,
		.tools-row form .btn {
			justify-content: flex-start;
			width: 100%;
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

	.tools-row .btn.active,
	.tools-row .again.mine {
		background: var(--accent-soft);
		color: var(--accent);
	}

	.again .votes {
		font-weight: 700;
	}
</style>
