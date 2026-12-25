<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { RecordingRemote } from '#lib/practice/recording-remote.svelte.ts';
	import type { ScoreFollower } from '#lib/practice/score-follower.svelte.ts';
	import Icon from './Icon.svelte';

	/**
	 * Under a playing Hörbeispiel in the practice viewer: the bar that runs along in the music, on
	 * or off, or the way to tap its lines when nobody has yet. Tapping itself is above the page
	 * (practice-score/FollowBar).
	 */
	interface Props {
		follower: ScoreFollower;
		remote: RecordingRemote;
		/** What the follow is kept under. */
		recording: string;
		/** Where the recording starts, in seconds. */
		from?: number;
	}
	let { follower, remote, recording, from = 0 }: Props = $props();
	const texts = t.practice.follow;
	const known = $derived(!!follower.follows[recording]);

	function start() {
		if (known && !confirm(texts.confirmAgain)) return;
		follower.start(remote, recording, from);
	}
</script>

{#if !follower.tapping}
	<div class="follow">
		{#if known}
			<label><input type="checkbox" checked={follower.shown} onchange={(event) => follower.show(event.currentTarget.checked)} />{texts.show}</label>
		{:else}
			<p>{texts.none}</p>
		{/if}
		<button type="button" class="btn small ghost" onclick={start}><Icon name="activity" size={14} />{known ? texts.again : texts.setUp}</button>
	</div>
{/if}

<style>
	.follow {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		padding-top: var(--space-2);
		border-top: 1px solid var(--hairline);
	}

	p {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	label {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-sm);
	}

	@media (pointer: coarse) {
		label,
		.btn {
			min-height: var(--tap);
		}
	}
</style>
