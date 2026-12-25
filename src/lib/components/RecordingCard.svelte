<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { AudioFile } from '#lib/music/listen.ts';
	import { formatDuration } from '#lib/repertoire/duration.ts';
	import { recordingName, recordingsTotal, type Recording } from '#lib/repertoire/recordings.ts';
	import { youtubeKey } from '#lib/practice/follow.ts';
	import type { ScoreFollower } from '#lib/practice/score-follower.svelte.ts';
	import { AudioRemote, YoutubeRemote } from '#lib/practice/recording-remote.svelte.ts';
	import Icon from './Icon.svelte';
	import PassageLoop from './PassageLoop.svelte';
	import YoutubePlayer from './YoutubePlayer.svelte';

	/**
	 * The piece's Hörbeispiele to hear and watch in the page: one chip per movement, section or
	 * version, the chosen one below. A YouTube video plays here (nothing loads before it's
	 * played); any other link opens on its site. Audio files from the piece's folder play below
	 * in the browser's own player. Once one plays, its speed and a passage to repeat are set
	 * under it (#614). In the practice viewer, `follower` lets a bar run along in the music.
	 */
	let { recordings, audio = [], title, follower }: { recordings: Recording[]; audio?: AudioFile[]; title: string; follower?: ScoreFollower } = $props();

	// The chip chosen, for these recordings: another piece (the page stays on navigation) starts at its first.
	const key = $derived(recordings.map((r) => r.url).join('\n'));
	let chosen = $state({ key: '', index: 0 });
	const index = $derived(chosen.key === key && chosen.index < recordings.length ? chosen.index : 0);
	const recording = $derived(recordings[index]);
	const name = (i: number) => recordingName(recordings, i, t.piece.recording);
	/** The audio files that were played, by address: only those show the controls. */
	let played = $state<Record<string, HTMLAudioElement>>({});
	// Per movement on its chip; all together under the player, once each has its length.
	const total = $derived(recordingsTotal(recordings));
</script>

{#if recording || audio.length}
	<div class="recordings">
		{#if recordings.length > 1}
			<div class="chips" role="group" aria-label={t.piece.recordingChoice}>
				{#each recordings as each, i (i)}
					<button type="button" class="chip" class:on={i === index} aria-pressed={i === index} onclick={() => (chosen = { key, index: i })}
						>{name(i)}{#if each.seconds}<span class="length">{formatDuration(each.seconds)}</span>{/if}</button
					>
				{/each}
			</div>
		{/if}
		{#if !recording}
			<!-- Only audio files in the folder. -->
		{:else if recording.youtube}
			<YoutubePlayer youtube={recording.youtube} start={recording.start} title={`${title} · ${name(index)}`}>
				{#snippet controls(frame)}
					{#key `${recording.youtube} ${recording.start}`}<PassageLoop recording={recording.youtube!} connect={() => new YoutubeRemote(frame)} follow={follower && { follower, key: youtubeKey(recording), from: recording.start }} />{/key}
				{/snippet}
			</YoutubePlayer>
		{:else}
			<a class="external" href={recording.url} target="_blank" rel="noopener noreferrer nofollow"><Icon name="headphones" size={16} />{t.practice.recording.open}</a>
		{/if}
		{#if recordings.length > 1 && total}
			<p class="total">{t.piece.recordingsTotal(formatDuration(total))}</p>
		{:else if recordings.length === 1 && recording?.seconds}
			<p class="total">{t.piece.recordingLength(formatDuration(recording.seconds))}</p>
		{/if}
		{#each audio as file (file.src)}
			<!-- Loads only what's played: the file streams in parts as it goes. -->
			<figure class="audio">
				{#if audio.length > 1 || recordings.length}<figcaption>{file.label}</figcaption>{/if}
				<audio controls preload="none" src={file.src} title={file.label} onplay={(event) => (played[file.src] = event.currentTarget)}></audio>
				{#if played[file.src]}<PassageLoop recording={file.src} connect={() => new AudioRemote(played[file.src])} follow={follower && { follower, key: file.src }} />{/if}
			</figure>
		{/each}
	</div>
{/if}

<style>
	.recordings {
		display: grid;
		gap: var(--space-2);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}

	/* Like the piece's section tabs, a size smaller. */
	.chip {
		min-height: 32px;
		padding: 0 12px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			background var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	.chip.on {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.length {
		margin-left: 6px;
		font-weight: 400;
		font-variant-numeric: tabular-nums;
		opacity: 0.75;
	}

	.total {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}

	.audio {
		display: grid;
		gap: var(--space-1);
		margin: 0;
	}

	.audio figcaption {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.audio audio {
		width: 100%;
	}

	.external {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-size: var(--text-sm);
	}
</style>
