<script lang="ts">
	import { onDestroy } from 'svelte';
	import { config } from '#lib/config/index.ts';
	import { formatDay } from '#lib/events/format.ts';
	import { showToast } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { AudioRemote } from '#lib/practice/recording-remote.svelte.ts';
	import { TakeRecorder } from '#lib/practice/take-recorder.svelte.ts';
	import { TAKE_LABEL_MAX, TAKE_MAX_SECONDS, takeUrl, type ShownTake } from '#lib/practice/takes.ts';
	import { formatDuration } from '#lib/repertoire/duration.ts';
	import Icon from './Icon.svelte';
	import PassageLoop from './PassageLoop.svelte';

	/**
	 * In the practice viewer: passages the others with this part have played in (#666), to play
	 * along with, slower or in a loop; and the member's own, recorded, heard and only then shared.
	 */
	let { file, takes, canRecord }: { file: string; takes: ShownTake[]; canRecord: boolean } = $props();
	const tx = t.takes;

	// Changed here as it's saved or deleted: loading the page anew would start the score again.
	let list = $derived(takes);
	let played = $state<Record<string, HTMLAudioElement>>({});
	/** Recordings this device can't play. */
	let unplayable = $state<Record<string, boolean>>({});

	const recorder = new TakeRecorder();
	onDestroy(() => recorder.discard());
	let label = $state('');
	let sending = $state(false);
	let message = $state<string | null>(null);

	/** What the server said, or that it couldn't be reached. */
	async function answer(response: Response): Promise<string> {
		const body = (await response.json().catch(() => null)) as { message?: string } | null;
		return body?.message || tx.problems.failed;
	}

	async function share(event: SubmitEvent) {
		event.preventDefault();
		if (!recorder.sound || sending) return;
		sending = true;
		message = null;
		const data = new FormData();
		data.set('datei', file);
		data.set('stelle', label);
		data.set('sekunden', String(Math.max(1, Math.round(recorder.seconds))));
		data.set('ton', recorder.sound, 'einspielung');
		try {
			const response = await fetch('/api/ueben/einspielungen', { method: 'POST', body: data });
			if (!response.ok) message = await answer(response);
			else {
				list = [(await response.json()) as ShownTake, ...list];
				recorder.discard();
				label = '';
				showToast(tx.shared);
			}
		} catch {
			message = tx.problems.failed;
		}
		sending = false;
	}

	async function remove(take: ShownTake) {
		if (!confirm(tx.confirmRemove(take.label))) return;
		message = null;
		try {
			const response = await fetch(takeUrl(take.id), { method: 'DELETE' });
			if (response.ok || response.status === 404) list = list.filter((each) => each.id !== take.id);
			else message = await answer(response);
		} catch {
			message = tx.problems.failed;
		}
	}
</script>

<section class="takes" aria-label={tx.title}>
	{#each list as take (take.id)}
		<figure>
			<figcaption>
				<strong>{take.label}</strong>
				<span>{take.mine ? tx.you : take.by} · {formatDay(take.day, config.locale)} · {formatDuration(take.seconds)}</span>
			</figcaption>
			<audio controls preload="none" src={takeUrl(take.id)} title={take.label} onplay={(event) => (played[take.id] = event.currentTarget)} onerror={() => (unplayable[take.id] = true)}></audio>
			{#if unplayable[take.id]}<p class="hint">{tx.unplayable}</p>{/if}
			{#if played[take.id]}<PassageLoop recording={takeUrl(take.id)} connect={() => new AudioRemote(played[take.id])} />{/if}
			{#if take.removable}<button type="button" class="btn ghost small" onclick={() => remove(take)} aria-label={tx.removeTake(take.label)}><Icon name="trash" size={14} />{tx.remove}</button>{/if}
		</figure>
	{:else}
		<p class="hint">{canRecord ? tx.empty : tx.none}</p>
	{/each}

	{#if canRecord}
		<div class="record">
			{#if recorder.state === 'recording'}
				<p class="time" role="status"><span class="dot" aria-hidden="true"></span>{tx.recording}</p>
				<p class="time" aria-hidden="true">{formatDuration(Math.floor(recorder.seconds))} / {formatDuration(TAKE_MAX_SECONDS)}</p>
				<button type="button" class="btn small" onclick={() => recorder.stop()}>{tx.stop}</button>
			{:else if recorder.state === 'done' && recorder.url}
				<audio controls src={recorder.url} title={tx.listen}></audio>
				<form onsubmit={share}>
					<label class="field">{tx.label}<input bind:value={label} required maxlength={TAKE_LABEL_MAX} placeholder={tx.placeholder} autocomplete="off" /></label>
					<p class="hint">{tx.whoHears}</p>
					<div class="actions">
						<button class="btn small" disabled={sending}>{sending ? tx.sharing : tx.share}</button>
						<button type="button" class="btn ghost small" onclick={() => recorder.discard()} disabled={sending}>{tx.discard}</button>
					</div>
				</form>
			{:else}
				<button type="button" class="btn small" onclick={() => recorder.start()} disabled={recorder.state === 'starting'}>{tx.record}</button>
				<p class="hint">{tx.recordHint}</p>
			{/if}
			{#if recorder.problem}<p class="msg error" role="alert">{tx.problems[recorder.problem]}</p>{/if}
		</div>
	{/if}
	{#if message}<p class="msg error" role="alert">{message}</p>{/if}
</section>

<style>
	.takes,
	.record,
	form {
		display: grid;
		gap: var(--space-3);
	}

	.takes {
		padding-right: var(--space-5);
	}

	figure {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding-bottom: var(--space-3);
		border-bottom: 1px solid var(--hairline);
	}

	figcaption {
		display: grid;
		overflow-wrap: anywhere;
	}

	figcaption span,
	.hint {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	p {
		margin: 0;
	}

	audio {
		width: 100%;
		min-width: 0;
		height: 40px;
	}

	.btn {
		justify-self: start;
	}

	.time {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.dot {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--danger);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	@media (prefers-reduced-motion: no-preference) {
		.dot {
			animation: blink 1.2s ease-in-out infinite alternate;
		}
	}

	@keyframes blink {
		to {
			opacity: 0.3;
		}
	}
</style>
