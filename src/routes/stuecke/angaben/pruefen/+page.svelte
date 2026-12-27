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
	import { searchWorks, WikidataBusyError, type WorkCandidate } from '#lib/music/wikidata.ts';
	import { bestOf, describeWork, sameComposer, sameTitle } from '#lib/music/work-lookup.ts';

	/**
	 * "Vorschläge prüfen": one card per piece with what the archive, Wikidata and IMSLP propose for
	 * its empty fields. A person ticks what's right and goes on; pieces nothing was found for are
	 * passed over by themselves. Only empty cells are ever filled, and each step can be undone.
	 */
	let { data, form } = $props();
	const tx = t.detailReview;
	type Piece = (typeof data.pieces)[number];
	interface Row {
		field: Piece['gaps'][number];
		value: string;
		source: string;
		sure: boolean;
	}
	interface Card {
		rows: Row[];
		/** Works the title may mean, when none is clearly it. */
		works: WorkCandidate[];
	}

	/** Skipped on this device: not shown again until asked for. */
	const SKIPPED = 'angaben:uebersprungen';
	const saving = new FormState();
	/** The pieces as they were on arriving: saving one takes it off the list, and the order must hold. */
	const queue = untrack(() => data.pieces);
	let skipped = $state<string[]>([]);
	let at = $state(0);
	let card = $state<Card | null>(null);
	let ticked = $state<string[]>([]);
	let problem = $state('');
	let picking = $state(false);
	let filled = $state(0);
	let lastStep = $state<string | null>(null);
	let passed = $state(0);
	let ended = false;
	onDestroy(() => (ended = true));

	const piece = $derived<Piece | undefined>(queue[at]);
	const chosen = $derived((card?.rows ?? []).filter((row) => ticked.includes(row.field)));

	const local = (each: Piece): Row[] => each.known.map(({ field, value, source }) => ({ field, value, source: t.composerTidy.sources[source], sure: true }));
	async function online(each: Piece, id: string): Promise<{ rows: Row[]; fits: boolean }> {
		const { work, proposals } = await describeWork(id, { ...each, genres: data.genres, knownComposers: data.knownComposers });
		const rows = bestOf(proposals).flatMap(({ field, value, source, sure }) => {
			const gap = each.gaps.find((name) => name === field);
			return gap ? [{ field: gap, value, source: t.suggest.sources[source], sure }] : [];
		});
		return { rows, fits: sameComposer(each.composer, work) };
	}
	/** The archive's own suggestions win; the others fill in what it doesn't know. */
	const merge = (own: Row[], more: Row[]) => [...own, ...more.filter((row) => !own.some(({ field }) => field === row.field))];

	async function cardOf(each: Piece): Promise<Card> {
		const own = local(each);
		if (each.gaps.every((gap) => own.some(({ field }) => field === gap))) return { rows: own, works: [] };
		const works = await searchWorks(each.title, each.composer);
		const clear = sameTitle(each.title, works);
		if (clear) {
			const { rows, fits } = await online(each, clear.id);
			if (fits) return { rows: merge(own, rows), works: [] };
		}
		return { rows: own, works: works.slice(0, 3) };
	}

	function show(next: Card) {
		card = next;
		ticked = next.rows.filter(({ sure }) => sure).map(({ field }) => field);
	}

	/** On from `at` to the next piece with something to decide. */
	async function seek() {
		card = null;
		problem = '';
		while (!ended && at < queue.length) {
			const each = queue[at];
			if (!skipped.includes(each.id)) {
				try {
					const next = await cardOf(each);
					if (ended) return;
					if (next.rows.length || next.works.length) return show(next);
					passed++;
				} catch (error) {
					const own = local(each);
					problem = error instanceof WikidataBusyError ? t.suggest.busy : t.suggest.onlineFailed;
					show({ rows: own, works: [] });
					return;
				}
				// Wikidata is strict about how fast it is asked.
				await new Promise((resolve) => setTimeout(resolve, 400));
			}
			at++;
		}
	}

	onMount(() => {
		const kept = readLocalJson(SKIPPED);
		if (Array.isArray(kept)) skipped = kept.filter((id): id is string => typeof id === 'string');
		void seek();
	});

	function go() {
		at++;
		void seek();
	}
	function skip() {
		if (piece) writeLocalJson(SKIPPED, (skipped = [...skipped, piece.id]));
		go();
	}
	function again() {
		writeLocal(SKIPPED, null);
		skipped = [];
		at = 0;
		void seek();
	}
	async function pick(work: WorkCandidate) {
		if (!piece || !card) return;
		picking = true;
		problem = '';
		try {
			const { rows } = await online(piece, work.id);
			const all = merge(card.rows, rows);
			if (all.length) show({ rows: all, works: [] });
			else problem = t.suggest.nothingInWork;
		} catch (error) {
			problem = error instanceof WikidataBusyError ? t.suggest.busy : t.suggest.onlineFailed;
		} finally {
			picking = false;
		}
	}
	function saved(result: Record<string, unknown> | undefined) {
		filled += Number(result?.filled ?? 0);
		lastStep = typeof result?.step === 'string' ? result.step : null;
		go();
	}
	function undone() {
		lastStep = null;
	}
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

{#if piece}
	{#key piece.id}
		<section class="ui-card" aria-label={piece.title} aria-busy={!card}>
			<WorkHero title={piece.title} composer={piece.composer} catalogue={piece.catalogue} genre={piece.genre} />
			<div class="body">
				{#if problem}<p class="msg info" role="status">{problem}</p>{/if}
				{#if !card}
					<p class="ui-hint looking" role="status">{tx.looking}</p>
				{:else}
					{#if card.rows.length}
						<form method="POST" action="?/fill" id="fill" use:enhance={saving.submit({ onSuccess: saved })}>
							<fieldset>
								<legend>{tx.right}</legend>
								{#each card.rows as row (row.field)}
									<label class="row">
										<input type="checkbox" bind:group={ticked} value={row.field} />
										<span class="name">{t.sheet.pieces.columns[row.field]}</span>
										<strong>{row.value}</strong>
										<span class="ui-hint">{row.source}{row.field === 'duration' ? ` · ${tx.original}` : ''}</span>
									</label>
								{/each}
							</fieldset>
							{#each chosen as row (row.field)}
								<input type="hidden" name="id" value={piece.id} />
								<input type="hidden" name="feld" value={row.field} />
								<input type="hidden" name="wert" value={row.value} />
							{/each}
						</form>
					{/if}
					{#if card.works.length}
						<div class="works">
							<h3>{t.suggest.whichWork}</h3>
							<WorkChoices works={card.works} {pick} busy={picking} />
						</div>
					{/if}
					<div class="actions">
						{#if card.rows.length}
							<button class="btn" form="fill" disabled={saving.busy || !chosen.length}><Icon name="check" size={16} />{tx.take}</button>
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
