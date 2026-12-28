<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { keepAwake } from '#lib/practice/keep-awake.ts';
	import { sendTime } from '#lib/practice/hub/reports.ts';
	import type { Stroke } from '#lib/practice/marks.ts';
	import { keepMarks, OWN_SCORES, readFile, readMarks, type OwnScore } from '#lib/practice/own-scores.ts';
	import { BEAT_SECONDS, PracticeClock } from '#lib/practice/practice.ts';
	import Icon from '../Icon.svelte';
	import PracticeScore from '../PracticeScore.svelte';
	import PracticeTools from '../PracticeTools.svelte';
	import Title from '../Title.svelte';

	/**
	 * One of the member's own scores in the practice viewer, with the pen, metronome and tuner.
	 * Pages and marks come from this device and stay on it. With practice time on, only the
	 * seconds go to the server, like those of the Übebereich's rounds.
	 */
	let { score, practising }: { score: OwnScore; practising: boolean } = $props();

	let marks = $state.raw<Record<number, Stroke[]> | null>(null);
	$effect(() => {
		let stale = false;
		readMarks(score.id)
			.catch(() => ({}))
			.then((found) => {
				if (!stale) marks = found;
			});
		return () => (stale = true);
	});

	$effect(keepAwake);

	$effect(() => {
		if (!practising) return;
		const clock = new PracticeClock(Date.now());
		// What couldn't be sent (offline) goes with the next report.
		let unsent = 0;
		const send = async () => {
			const seconds = unsent + clock.take();
			unsent = 0;
			unsent += seconds - (await sendTime(seconds)).done;
		};
		const tick = () => clock.tick(Date.now(), document.visibilityState === 'visible');
		const active = () => clock.activity(Date.now());
		const hidden = () => {
			tick();
			if (document.visibilityState === 'hidden') void send();
		};
		const ticker = setInterval(tick, 5000);
		const reporter = setInterval(send, BEAT_SECONDS * 1000);
		const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
		for (const name of events) addEventListener(name, active, { passive: true, capture: true });
		document.addEventListener('visibilitychange', hidden);
		return () => {
			tick();
			void send();
			clearInterval(ticker);
			clearInterval(reporter);
			for (const name of events) removeEventListener(name, active, { capture: true });
			document.removeEventListener('visibilitychange', hidden);
		};
	});
</script>

<Title title={score.title} />

<div class="head">
	<a class="back" href={OWN_SCORES}><Icon name="back" size={18} /><span class="word">{t.ownScores.back}</span></a>
	<div class="what">
		<h1>{score.title}</h1>
		<span>{[score.part, score.composer].filter(Boolean).join(' · ')}</span>
	</div>
</div>

{#snippet toolPanel()}<PracticeTools tool="tools" />{/snippet}

{#if marks}
	<PracticeScore file={score.id} local={{ read: readFile, keep: keepMarks }} {marks} share={false} tools={[{ value: 'tools', label: t.practice.viewer.tools }]} panel={toolPanel} />
{/if}

<style>
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-3);
	}

	.back {
		flex: none;
		margin: 0;
	}

	.what {
		display: grid;
		flex: 1;
		min-width: 0;
	}

	h1 {
		margin: 0;
		font-family: inherit;
		font-size: var(--text-lg);
		font-weight: 700;
		letter-spacing: 0;
	}

	h1,
	.what span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.what span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	/* On a phone the arrow alone; its words stay for screen readers. */
	@media (max-width: 560px) {
		.back .word {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
</style>
