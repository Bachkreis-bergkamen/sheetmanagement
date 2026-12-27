<script lang="ts">
	import { formatDuration } from '#lib/repertoire/duration.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { FoundRecording } from '#lib/music/recording-match.ts';
	import Icon from './Icon.svelte';
	import YoutubePlayer from './YoutubePlayer.svelte';

	/** Recordings found for a piece, to listen to and pick one, or none of them. */
	let { recordings, chosen, choose }: { recordings: FoundRecording[]; chosen: string; choose: (id: string) => void } = $props();
	const group = $props.id();
	/** The one being listened to. Nothing loads from YouTube before that. */
	let playing = $state<string | null>(null);
</script>

<fieldset>
	<legend>{t.detailReview.recordings}</legend>
	{#each recordings as recording (recording.id)}
		<div class="row">
			<label>
				<input type="radio" name={group} checked={chosen === recording.id} onchange={() => choose(recording.id)} />
				<span class="main">
					<strong>{recording.title}</strong>
					<span class="ui-hint">{recording.channel} · {formatDuration(recording.seconds)}</span>
				</span>
			</label>
			<button
				class="btn ghost small"
				type="button"
				title={t.suggest.listenHint}
				aria-label={`${playing === recording.id ? t.suggest.stopListening : t.suggest.listen}: ${recording.title}`}
				onclick={() => (playing = playing === recording.id ? null : recording.id)}
			>
				<Icon name={playing === recording.id ? 'x' : 'headphones'} size={16} />{playing === recording.id ? t.suggest.stopListening : t.suggest.listen}
			</button>
			{#if playing === recording.id}<div class="player"><YoutubePlayer youtube={recording.id} title={recording.title} plays /></div>{/if}
		</div>
	{/each}
	<div class="row">
		<label>
			<input type="radio" name={group} checked={!chosen} onchange={() => choose('')} />
			<span class="main">{t.detailReview.noRecording}</span>
		</label>
	</div>
</fieldset>

<style>
	fieldset {
		min-inline-size: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin: 0 0 var(--space-1);
		padding: 0;
		font-weight: 600;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0 var(--space-3);
	}

	.row + .row {
		border-top: 1px solid var(--hairline);
	}

	label {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 52px;
		padding: var(--space-2) 0;
		cursor: pointer;
	}

	input {
		flex: none;
		width: 22px;
		height: 22px;
		margin: 0;
		accent-color: var(--accent);
	}

	.main {
		display: grid;
		gap: 2px;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	strong {
		font-weight: 600;
	}

	.player {
		grid-column: 1 / -1;
		width: min(100%, 480px);
		padding-bottom: var(--space-3);
	}
</style>
