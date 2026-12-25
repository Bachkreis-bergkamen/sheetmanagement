<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { clockText } from '#lib/album/album.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { readLocalJson, writeLocalJson } from '#lib/local-storage.ts';
	import { addPassage, MIN_LOOP, PASSAGE_NAME_MAX, PASSAGES_KEY, passagesOf, RATES, withPassages, type Passage } from '#lib/practice/passages.ts';
	import type { RecordingRemote } from '#lib/practice/recording-remote.svelte.ts';
	import type { ScoreFollower } from '#lib/practice/score-follower.svelte.ts';
	import FollowChoice from './FollowChoice.svelte';
	import Icon from './Icon.svelte';
	import Segmented from './Segmented.svelte';

	/**
	 * Under a playing Hörbeispiel (#614): how fast it plays, and one passage in a loop, its start
	 * and end set while it plays. Named passages stay on this device, per recording.
	 */
	interface Props {
		/** Connects to the player; called once the controls are on the page. */
		connect: () => RecordingRemote;
		/** The YouTube id or the file, which the passages are kept under. */
		recording: string;
		/** In the practice viewer: the bar that follows the recording through the part, kept under `key`; the recording starts at `from`. */
		follow?: { follower: ScoreFollower; key: string; from?: number };
	}
	let { connect, recording, follow }: Props = $props();
	const texts = t.practice.recording;

	let remote = $state.raw<RecordingRemote>();
	let passages = $state<Passage[]>([]);
	/** The start alone, until the end is set. */
	let from = $state<number | null>(null);
	let naming = $state(false);
	let name = $state('');
	onMount(() => {
		remote = connect();
		passages = passagesOf(readLocalJson(PASSAGES_KEY), recording);
	});
	onDestroy(() => {
		if (remote) follow?.follower.release(remote);
		remote?.destroy();
	});
	// The one that plays is the one the bar follows.
	$effect(() => {
		if (remote?.playing) follow?.follower.use(remote, follow.key);
	});

	const time = $derived(remote?.time ?? 0);
	const loop = $derived(remote?.loop ?? null);
	const start = $derived(loop?.start ?? from);
	const current = $derived(passages.find((each) => each.start === loop?.start && each.end === loop?.end));
	const percent = (rate: number) => `${rate * 100} %`;
	const rates = RATES.map((rate) => ({ value: String(rate), label: percent(rate) }));

	const now = () => Math.round(time * 10) / 10;
	function setStart() {
		remote?.repeat(null);
		naming = false;
		from = now();
	}
	function setEnd() {
		if (start === null) return;
		remote?.repeat({ start, end: now() });
		from = null;
	}
	function clear() {
		remote?.repeat(null);
		from = null;
		naming = false;
	}
	function play(passage: Passage) {
		from = null;
		naming = false;
		remote?.repeat({ start: passage.start, end: passage.end });
	}

	function keep(next: Passage[]) {
		passages = next;
		writeLocalJson(PASSAGES_KEY, withPassages(readLocalJson(PASSAGES_KEY), recording, next));
	}
	function save(event: SubmitEvent) {
		event.preventDefault();
		const next = loop && addPassage(passages, loop, name);
		if (!next) return;
		keep(next);
		naming = false;
		name = '';
	}
</script>

{#if remote}
	<div class="loop" role="group" aria-label={texts.practise}>
		<Segmented options={rates} label={texts.speed} bind:value={() => String(rates.some((each) => each.value === String(remote!.rate)) ? remote!.rate : 1), (rate) => remote!.setRate(Number(rate))} />

		<div class="row">
			<button type="button" class="btn small ghost" onclick={setStart}>{start === null ? texts.start : texts.startAt(clockText(Math.floor(start)))}</button>
			<button type="button" class="btn small ghost" disabled={start === null || time < start + MIN_LOOP} onclick={setEnd}>{loop ? texts.endAt(clockText(Math.floor(loop.end))) : texts.end}</button>
			{#if start !== null}<button type="button" class="btn small ghost" onclick={clear}><Icon name="x" size={14} />{texts.clear}</button>{/if}
			{#if loop && !current && !naming}<button type="button" class="btn small ghost" onclick={() => (naming = true)}><Icon name="parts" size={14} />{texts.keep}</button>{/if}
		</div>
		<p class="state" role="status">{loop ? texts.repeating(current?.name ?? `${clockText(Math.floor(loop.start))}–${clockText(Math.floor(loop.end))}`) : start === null ? '' : texts.waitingForEnd}</p>

		{#if naming}
			<form class="row" onsubmit={save}>
				<!-- svelte-ignore a11y_autofocus: opened by "Merken", the name is the next thing to type -->
				<input bind:value={name} aria-label={texts.name} placeholder={texts.nameHint} maxlength={PASSAGE_NAME_MAX} required autofocus autocomplete="off" />
				<button class="btn small"><Icon name="check" size={14} />{texts.save}</button>
			</form>
		{/if}

		{#if passages.length}
			<ul aria-label={texts.passages}>
				{#each passages as passage (passage.name)}
					<li>
						<button type="button" class="passage" class:on={passage === current} aria-pressed={passage === current} onclick={() => play(passage)}>{passage.name}</button>
						{#if passage === current}<button type="button" class="forget" onclick={() => keep(passages.filter((each) => each !== passage))} aria-label={texts.forget(passage.name)} title={texts.forget(passage.name)}><Icon name="trash" size={14} /></button>{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if follow}<FollowChoice follower={follow.follower} {remote} recording={follow.key} from={follow.from} />{/if}
	</div>
{/if}

<style>
	.loop {
		display: grid;
		gap: var(--space-2);
	}

	.row,
	ul {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: inline-flex;
		align-items: center;
	}

	input {
		flex: 1 1 120px;
		min-width: 0;
	}

	.btn {
		font-variant-numeric: tabular-nums;
	}

	.state {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.state:empty {
		display: none;
	}

	/* Like the movements' chips above the player. */
	.passage {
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
	}

	.passage.on {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.forget {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border: 0;
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}

	@media (pointer: coarse) {
		.passage,
		.btn,
		.forget {
			min-height: var(--tap);
		}

		.forget {
			width: var(--tap);
		}
	}
</style>
