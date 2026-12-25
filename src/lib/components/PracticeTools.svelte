<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { Listening } from '#lib/music/listen.ts';
	import type { ScoreFollower } from '#lib/practice/score-follower.svelte.ts';
	import RecordingCard from './RecordingCard.svelte';
	import Metronome from './Metronome.svelte';
	import Tuner from './Tuner.svelte';

	/**
	 * A tool of the practice viewer: the piece's recording, or metronome, tuner and drone with a
	 * tab each (all keep running while another is shown). Beside the page (PracticeScore) or in
	 * a window of its own, e.g. on a second screen (/ueben/[id]/werkzeuge). The recording: the
	 * folder's audio files in the browser's own player, and the link from "Hörbeispiel".
	 */
	let { tool, recording = null, title = '', follower }: { tool: 'recording' | 'tools'; recording?: Listening | null; title?: string; follower?: ScoreFollower } = $props();

	type Tab = 'metronome' | 'tuner' | 'drone';
	let tab = $state<Tab>('metronome');
	const TABS: Tab[] = ['metronome', 'tuner', 'drone'];
</script>

{#if tool === 'recording' && recording}
	<!-- One chip per movement or version; the video plays beside the page, from where it starts. -->
	<section class="recording" aria-label={t.practice.recording.title}>
		<RecordingCard recordings={recording.recordings} audio={recording.audio} {title} {follower} />
	</section>
{:else if tool === 'tools'}
	<div class="tabs" role="group" aria-label={t.practice.viewer.tools}>
		{#each TABS as each (each)}
			<button type="button" class:on={tab === each} aria-pressed={tab === each} onclick={() => (tab = each)}>{t.practice[each].title}</button>
		{/each}
	</div>
	<div hidden={tab !== 'metronome'}><Metronome /></div>
	<div hidden={tab === 'metronome'}><Tuner show={tab === 'drone' ? 'drone' : 'tuner'} /></div>
{/if}

<style>
	/* Three short words, wrapping in a very narrow panel. */
	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 2px;
		margin: 0 0 var(--space-3);
		padding: 3px;
		border-radius: var(--radius-control);
		background: color-mix(in oklab, var(--text) 6%, transparent);
	}

	.tabs button {
		flex: 1 1 auto;
		min-width: 0;
		min-height: 32px;
		padding: 0 var(--space-1);
		border: 0;
		border-radius: calc(var(--radius-control) - 2px);
		background: none;
		color: var(--text-muted);
		font: inherit;
		font-size: var(--text-xs);
		cursor: pointer;
	}

	.tabs button.on {
		background: var(--surface);
		box-shadow: var(--shadow);
		color: var(--text);
		font-weight: 600;
	}

	[hidden] {
		display: none;
	}

	.recording {
		display: grid;
		gap: var(--space-2);
		padding-right: var(--space-5);
	}
</style>
