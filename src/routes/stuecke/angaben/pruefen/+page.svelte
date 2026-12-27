<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import WorkChoices from '#lib/components/WorkChoices.svelte';
	import WorkHero from '#lib/components/WorkHero.svelte';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { readLocalJson, writeLocal, writeLocalJson } from '#lib/local-storage.ts';
	import { recordingCell } from '#lib/find-recordings.ts';
	import { isEmpty, mergeRows, reviewCard, rowsOfWork, type ReviewCard, type ReviewRow } from '#lib/music/review-card.ts';
	import type { FoundRecording } from '#lib/music/recording-match.ts';
	import { WikidataBusyError, type WorkCandidate } from '#lib/music/wikidata.ts';
	import RecordingChoices from '#lib/components/RecordingChoices.svelte';
	import { formatDuration } from '#lib/repertoire/duration.ts';

	/**
	 * "Vorschläge prüfen": one card per piece with what the archive, Wikidata, IMSLP and YouTube
	 * propose for its empty fields. A person ticks what's right and goes on; pieces nothing was
	 * found for are passed over by themselves. The next card is looked up while this one is read.
	 * Only empty cells are ever filled, and each step can be undone.
	 */
	let { data, form } = $props();
	const tx = t.detailReview;
	const words = $derived({ genres: data.genres, knownComposers: data.knownComposers });

	/** Skipped on this device: not shown again until asked for. */
	const SKIPPED = 'angaben:uebersprungen';
	/** Between two pieces with nothing to show: Wikidata is strict about how fast it is asked. */
	const PAUSE_MS = 400;
	const saving = new FormState();
	/** The pieces as they were on arriving: saving one takes it off the list, and the order must hold. */
	const queue = untrack(() => data.pieces);
	let skipped = $state<string[]>([]);
	let at = $state(0);
	let card = $state<ReviewCard | null>(null);
	let ticked = $state<string[]>([]);
	/** The recording picked, by its video's id; empty for none. */
	let recording = $state('');
	let problem = $state('');
	let picking = $state(false);
	let filled = $state(0);
	let lastStep = $state<string | null>(null);
	let passed = $state(0);
	/** YouTube has no searches left today. */
	let waits = $state(false);
	let ended = false;
	onDestroy(() => (ended = true));

	const piece = $derived(queue.at(at));
	const heard = $derived(card?.recordings.find(({ id }) => id === recording));
	/** The recording's length stands before the original's. */
	const rows = $derived.by((): ReviewRow[] => {
		const own = card?.rows ?? [];
		if (!heard || !piece?.gaps.includes('duration')) return own;
		return [...own.filter(({ field }) => field !== 'duration'), { field: 'duration', value: formatDuration(heard.seconds), source: tx.recordingLength, sure: true }];
	});
	const chosen = $derived([
		...rows.filter((row) => ticked.includes(row.field)),
		...(heard ? [{ field: 'recording' as const, value: recordingCell(heard) }] : [])
	]);

	interface Found {
		at: number;
		card: ReviewCard | null;
		passed: number;
		waits: boolean;
	}
	/** The next piece from `from` on with something to decide. */
	async function find(from: number): Promise<Found> {
		const found: Found = { at: from, card: null, passed: 0, waits: false };
		for (; !ended && found.at < queue.length; found.at++) {
			const each = queue[found.at];
			if (skipped.includes(each.id)) continue;
			const next = await reviewCard(each, words);
			found.waits ||= next.waits;
			if (!isEmpty(next) || next.problems.length) return { ...found, card: next };
			if (!next.waits) found.passed++;
			await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
		}
		return found;
	}
	const failed = (found: Found) => !!found.card?.problems.length;

	let ahead: Promise<Found> | null = null;
	let current = 0;
	/** Shows what was found; the piece after it is looked up meanwhile. */
	async function show(search: Promise<Found>) {
		const mine = ++current;
		card = null;
		problem = '';
		let found = await search;
		// A source may answer again by now.
		if (failed(found) && search === ahead) found = await find(found.at);
		if (ended || mine !== current) return;
		at = found.at;
		passed += found.passed;
		waits ||= found.waits;
		if (!found.card) return;
		deal(found.card);
		problem = found.card.problems.join(' ');
		ahead = failed(found) ? null : find(at + 1);
	}

	function deal(next: ReviewCard) {
		card = next;
		ticked = next.rows.filter(({ sure }) => sure).map(({ field }) => field);
		choose(next.recordings.find(({ fits }) => fits));
	}
	/** Its length is taken along, unless the archive has another arrangement than the one that plays. */
	function choose(found: FoundRecording | undefined) {
		recording = found?.id ?? '';
		ticked = ticked.filter((field) => field !== 'duration');
		if (found ? found.lengthFits : card?.rows.some(({ field, sure }) => field === 'duration' && sure)) ticked.push('duration');
	}

	onMount(() => {
		const kept = readLocalJson(SKIPPED);
		if (Array.isArray(kept)) skipped = kept.filter((id): id is string => typeof id === 'string');
		void show(find(0));
	});

	const go = () => show(ahead ?? find(at + 1));
	function skip() {
		if (piece) writeLocalJson(SKIPPED, (skipped = [...skipped, piece.id]));
		void go();
	}
	function again() {
		writeLocal(SKIPPED, null);
		skipped = [];
		passed = 0;
		void show(find(0));
	}
	async function pick(work: WorkCandidate) {
		if (!piece || !card) return;
		const mine = current;
		picking = true;
		problem = '';
		try {
			const found = await rowsOfWork(piece, work.id, words);
			if (mine !== current || !card) return;
			const more = mergeRows(card.rows, found.rows);
			if (more.length === card.rows.length) problem = t.suggest.nothingInWork;
			else {
				ticked = [...ticked, ...more.slice(card.rows.length).flatMap(({ field, sure }) => (sure ? [field] : []))];
				card = { ...card, rows: more, works: [] };
			}
		} catch (error) {
			problem = error instanceof WikidataBusyError ? t.suggest.busy : t.suggest.onlineFailed;
		} finally {
			picking = false;
		}
	}
	function saved(result: Record<string, unknown> | undefined) {
		filled += Number(result?.filled ?? 0);
		lastStep = typeof result?.step === 'string' ? result.step : null;
		void go();
	}
	function undone() {
		lastStep = null;
	}
	/** After the first card, Enter is enough to take one after the other. */
	const ready = (button: HTMLButtonElement) => {
		if (filled) button.focus({ preventScroll: true });
	};
</script>

<Title title={tx.title} />
<Crumbs items={[{ href: '/stuecke/angaben', label: t.details.title }]} />
<PageHeader title={tx.title} lead={tx.lead} />

<div class="top">
	<progress max={Math.max(1, queue.length)} value={Math.min(at, queue.length)} aria-label={tx.progress(Math.min(at + 1, queue.length), queue.length)}></progress>
	<span class="ui-hint">{at < queue.length ? tx.progress(at + 1, queue.length) : ''}</span>
</div>

{#if form && 'message' in form && form.message}<p class="msg error" role="alert">{form.message}</p>{/if}
{#if lastStep}
	<form class="msg ok" method="POST" action="?/undo" use:enhance={saving.submit({ onSuccess: undone })}>
		<Icon name="check" size={16} /><span role="status">{tx.saved}</span>
		<input type="hidden" name="schritt" value={lastStep} />
		<button class="btn ghost small" disabled={saving.busy}><Icon name="history" size={14} />{t.composerTidy.undo}</button>
	</form>
{/if}

{#if waits}<p class="msg info" role="status">{tx.waiting}</p>{/if}

{#if piece}
	{#key piece.id}
		<section class="ui-card" aria-label={piece.title} aria-busy={!card}>
			<WorkHero title={piece.title} composer={piece.composer} catalogue={piece.catalogue} genre={piece.genre} />
			<div class="body">
				{#if problem}<p class="msg info" role="status">{problem}</p>{/if}
				{#if !card}
					<p class="ui-hint looking" role="status">{tx.looking}</p>
				{:else}
					<form method="POST" action="?/fill" id="fill" use:enhance={saving.submit({ onSuccess: saved })}>
						{#if card.recordings.length}
							<RecordingChoices recordings={card.recordings} chosen={recording} choose={(id) => choose(card?.recordings.find((each) => each.id === id))} />
						{/if}
						{#if rows.length}
							<fieldset>
								<legend>{tx.right}</legend>
								{#each rows as row (row.field)}
									<label class="row">
										<input type="checkbox" bind:group={ticked} value={row.field} />
										<span class="name">{t.sheet.pieces.columns[row.field]}</span>
										<strong>{row.value}</strong>
										<span class="ui-hint">{row.source}</span>
									</label>
								{/each}
							</fieldset>
						{/if}
						{#each chosen as { field, value } (field)}
							<input type="hidden" name="id" value={piece.id} />
							<input type="hidden" name="feld" value={field} />
							<input type="hidden" name="wert" {value} />
						{/each}
					</form>
					{#if card.works.length}
						<div class="works">
							<h3>{t.suggest.whichWork}</h3>
							<WorkChoices works={card.works} {pick} busy={picking} />
						</div>
					{/if}
					<div class="actions">
						{#if isEmpty(card)}
							<button class="btn" type="button" onclick={() => show(find(at))}><Icon name="refresh" size={16} />{tx.tryAgain}</button>
						{:else}
							<button class="btn" form="fill" disabled={saving.busy || !chosen.length} {@attach ready}><Icon name="check" size={16} />{tx.take}</button>
						{/if}
						<button class="btn secondary" type="button" onclick={skip} disabled={saving.busy}>{tx.skip}</button>
						<a class="btn ghost" href="/stuecke/{encodeURIComponent(piece.id)}/bearbeiten"><Icon name="edit" size={16} />{tx.byHand}</a>
					</div>
				{/if}
			</div>
		</section>
	{/key}
{:else}
	<section class="ui-card end">
		<h2>{filled ? tx.done(filled) : tx.nothingLeft}</h2>
		{#if passed}<p>{tx.passed(passed)}</p>{/if}
		<div class="actions">
			<a class="btn" href="/stuecke/angaben">{t.details.backToList}</a>
			{#if skipped.length}<button class="btn secondary" type="button" onclick={again}>{tx.showSkipped(skipped.length)}</button>{/if}
		</div>
	</section>
{/if}

<style>
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}

	progress {
		flex: 1;
		height: 8px;
		overflow: hidden;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		accent-color: var(--accent);
	}

	progress::-webkit-progress-bar {
		background: var(--surface-2);
	}

	progress::-webkit-progress-value {
		background: var(--accent);
	}

	.msg {
		margin-bottom: var(--space-4);
	}

	.msg .btn {
		margin-left: auto;
	}

	section {
		padding: 0;
		overflow: hidden;
	}

	.body,
	.end {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
	}

	.body .msg,
	.end :is(h2, p) {
		margin: 0;
	}

	.looking {
		min-height: 120px;
		margin: 0;
	}

	form#fill {
		display: grid;
		gap: var(--space-5);
	}

	fieldset {
		min-inline-size: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend,
	h3 {
		margin: 0 0 var(--space-2);
		padding: 0;
		font-size: var(--text-base);
		font-weight: 600;
	}

	/* One field a line: what it is, what goes in, and who says so. */
	.row {
		display: grid;
		grid-template-columns: auto 9em 1fr auto;
		align-items: center;
		gap: 2px var(--space-3);
		min-height: 52px;
		padding: var(--space-2) 0;
		cursor: pointer;
	}

	.row + .row {
		border-top: 1px solid var(--hairline);
	}

	.row input {
		width: 22px;
		height: 22px;
		accent-color: var(--accent);
	}

	.row strong {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.name {
		color: var(--text-muted);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	@media (max-width: 600px) {
		.row {
			grid-template-columns: auto 1fr;
		}

		.row :is(strong, .ui-hint) {
			grid-column: 2;
		}

		.actions .btn {
			width: 100%;
			justify-content: center;
		}
	}
</style>
