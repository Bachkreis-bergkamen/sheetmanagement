<script lang="ts">
	import { manyComposers } from '#lib/repertoire/contents.ts';
	import * as t from '#lib/i18n/texts.ts';
	import ConcertRow from '../ConcertRow.svelte';
	import EventRow from '../EventRow.svelte';
	import FactsText from '../FactsText.svelte';
	import OrchestraSeating from '../OrchestraSeating.svelte';
	import RecordingCard from '../RecordingCard.svelte';
	import YoutubePlayer from '../YoutubePlayer.svelte';
	import type { PieceData } from './types.ts';

	/** Beside the parts, only to know: how it sounds, where it's played next, its background, where it was, what else there is. */
	let { data }: { data: PieceData } = $props();

	const piece = $derived(data.piece);
</script>

{#snippet pieceLinks(pieces: typeof data.moreByComposer)}
	<ul class="more-list">
		{#each pieces as other (other.id)}
			<li>
				<a href="/stuecke/{other.id}">
					<span class="more-title">{other.title}</span>
					{#if other.catalogue}<span class="muted">{other.catalogue}</span>{/if}
					{#each other.programs as program (program)}<span class="tag program">{program}</span>{/each}
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<aside aria-label={t.piece.about}>
	{#if piece.recordings.length || piece.audio.length}
		<!-- To hear and watch: one chip per movement, section or version, from "Hörbeispiel"; audio files from the folder below. -->
		<section class="block" id="hoerbeispiel" aria-labelledby="hoerbeispiel-title">
			<h2 class="ui-label" id="hoerbeispiel-title">{piece.recordings.length + piece.audio.length > 1 ? t.piece.recordings : t.piece.recording}</h2>
			<div class="ui-card listen-card">
				<RecordingCard recordings={piece.recordings} audio={piece.audio} title={piece.title} />
			</div>
		</section>
	{/if}

	{#if data.recordings.length}
		<!-- Our own recordings of it (#408): from the concerts' albums, starting where it starts. Small, beside the parts. -->
		<section class="block" aria-labelledby="ours-title">
			<h2 class="ui-label" id="ours-title">{t.albumLink.ours}</h2>
			<div class="ui-card listen-card ours">
				<p class="ours-lead">{t.albumLink.oursLead}</p>
				{#each data.recordings as recording (recording.id)}
					<div class="recording">
						<a href={recording.href}><strong>{recording.album}</strong>{recording.when ? ` · ${recording.when}` : ''}</a>
						<YoutubePlayer youtube={recording.youtube} start={recording.start} title={recording.title} />
					</div>
				{/each}
			</div>
		</section>
	{/if}

	{#if data.upcoming.length}
		<!-- Where the piece is next: the concert it's played at and the rehearsals that plan it. -->
		<section class="block">
			<h2 class="ui-label">{t.piece.upcoming}</h2>
			<ul class="ui-list">
				{#each data.upcoming as event (event.id)}
					<li><EventRow {event} /></li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if piece.facts.paragraphs.length}
		<!-- Background (#411): where it comes from, stories to tell; what the Moderation and the Programmheft print. -->
		<section class="block" aria-labelledby="facts-title">
			<h2 class="ui-label" id="facts-title">{t.facts.title}</h2>
			<div class="ui-card facts"><FactsText facts={piece.facts} /></div>
		</section>
	{/if}

	<!-- To look up now and then: closed until asked for, one card instead of four blocks. -->
	<section class="block" aria-labelledby="more-title">
		<h2 class="ui-label" id="more-title">{t.piece.more}</h2>
		<div class="ui-card more">
			{#if piece.besetzung.voices.length}
				<!-- The Besetzung as a seating plan (#249). -->
				<details class="ui-disclosure">
					<summary>{t.seating.title}</summary>
					<div class="besetzung">
						<OrchestraSeating voices={piece.besetzung.voices} missing={piece.besetzung.missing} score={piece.besetzung.score} soloists={piece.besetzung.soloists} />
					</div>
				</details>
			{/if}
			{#if data.playedAt.length}
				<details class="ui-disclosure">
					<summary>{t.piece.playedAt} <span class="muted">{data.playedAt.length}</span></summary>
					<ul class="ui-list concerts">
						{#each data.playedAt as concert (concert.id)}
							<li><ConcertRow {concert} /></li>
						{/each}
					</ul>
				</details>
			{:else}
				<p class="quiet">{data.sheet === 'ok' ? t.piece.playedAtNone : t.piece.playedAtNoSheet}</p>
			{/if}
			{#if data.otherVersions.length}
				<details class="ui-disclosure">
					<summary>{t.piece.otherVersions} <span class="muted">{data.otherVersions.length}</span></summary>
					{@render pieceLinks(data.otherVersions)}
				</details>
			{/if}
			{#if piece.composer && data.moreByComposer.length}
				<details class="ui-disclosure">
					<summary>{manyComposers(piece.composer) ? t.piece.moreByAny : t.piece.moreBy(piece.composer)} <span class="muted">{data.moreByComposer.length}</span></summary>
					{@render pieceLinks(data.moreByComposer)}
				</details>
			{/if}
		</div>
	</section>
</aside>

<style>
	.ours {
		display: grid;
		gap: var(--space-3);
	}

	.listen-card {
		padding: var(--space-3);
	}

	.ours-lead {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.recording {
		display: grid;
		gap: var(--space-2);
		font-size: var(--text-sm);
	}

	.tag {
		padding: 1px var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.tag.program {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.facts {
		padding: var(--space-4);
		font-size: var(--text-sm);
	}

	.more {
		padding: 0 var(--space-4);
	}

	.more > * + * {
		border-top: 1px solid var(--hairline);
	}

	.more summary {
		min-height: 52px;
	}

	.more details[open] {
		padding-bottom: var(--space-4);
	}

	.concerts {
		box-shadow: none;
	}

	.quiet {
		margin: 0;
		padding: var(--space-4) 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.block {
		margin-bottom: var(--space-6);
	}

	.more-list {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.more-list a {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		height: 100%;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
		transition: background var(--fast) var(--ease);
	}

	.more-list a:hover {
		background: var(--surface-2);
	}

	.more-title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}
</style>
