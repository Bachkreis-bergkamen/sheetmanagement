<script lang="ts">
	import { manyComposers } from '#lib/repertoire/contents.ts';
	import * as t from '#lib/i18n/texts.ts';
	import FactsText from '../FactsText.svelte';
	import OrchestraSeating from '../OrchestraSeating.svelte';
	import RecordingCard from '../RecordingCard.svelte';
	import YoutubePlayer from '../YoutubePlayer.svelte';
	import PieceDetails from './PieceDetails.svelte';
	import type { PieceData } from './types.ts';

	/** What one may want to know: how it sounds, its background, its details, and what else there is by the composer. */
	let { data, editing }: { data: PieceData; editing: boolean } = $props();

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

<div class="about">
<div>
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

	{#if piece.facts.paragraphs.length}
		<!-- Background (#411): where it comes from, stories to tell; what the Moderation and the Programmheft print. -->
		<section class="block" aria-labelledby="facts-title">
			<h2 class="ui-label" id="facts-title">{t.facts.title}</h2>
			<div class="ui-card facts"><FactsText facts={piece.facts} /></div>
		</section>
	{/if}

</div>

<div>
	<section class="block" aria-labelledby="details-title">
		<h2 class="ui-label" id="details-title">{t.piece.details}</h2>
		<div class="ui-card more">
			<PieceDetails {piece} {editing} picture={data.banner.picture} />
			{#if piece.besetzung.voices.length}
				<!-- The Besetzung as a seating plan (#249). -->
				<details class="ui-disclosure">
					<summary>{t.seating.title}</summary>
					<div class="besetzung">
						<OrchestraSeating voices={piece.besetzung.voices} missing={piece.besetzung.missing} score={piece.besetzung.score} soloists={piece.besetzung.soloists} />
					</div>
				</details>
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
</div>
</div>

<style>
	.about {
		display: grid;
		gap: 0 var(--space-6);
	}

	.about > div {
		min-width: 0;
	}

	@media (min-width: 880px) {
		.about {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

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
