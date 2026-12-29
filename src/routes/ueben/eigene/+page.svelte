<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import ImslpSearch from '#lib/components/own-scores/ImslpSearch.svelte';
	import ScoreForm from '#lib/components/own-scores/ScoreForm.svelte';
	import ScorePicker from '#lib/components/own-scores/ScorePicker.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { showError } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { FoundWork } from '#lib/music/imslp-search.ts';
	import { keepViewers } from '#lib/offline/parts.svelte.ts';
	import { isPdfFile, pagesPdf } from '#lib/offers/pages-pdf.ts';
	import { addScore, isPdf, listScores, OWN_SCORES, readFile, removeScore, renameScore, reorderScore, scoreHref, takeShared, titleFrom, type OwnScore, type ScoreNames } from '#lib/practice/own-scores.ts';

	/**
	 * The member's own scores: the list, a search on IMSLP, and with ?stueck=<id> one of them in
	 * the practice viewer. Everything is read from this device, so the page works offline as it is.
	 */
	let { data } = $props();
	const tx = t.ownScores;

	let scores = $state.raw<OwnScore[]>([]);
	/** The device was asked what it has; `false` for `works` when it can't keep any. */
	let ready = $state(false);
	let works = $state(true);
	const opened = $derived(page.url.searchParams.get('stueck'));
	const score = $derived(scores.find(({ id }) => id === opened));

	/** The IMSLP work whose steps are open: a file picked now is most likely from there. */
	let work = $state<FoundWork | null>(null);
	/** Files still to be named and saved, one form after another. */
	let waiting = $state.raw<{ names: ScoreNames; pdf: Blob; photos?: boolean }[]>([]);
	let editing = $state.raw<OwnScore | null>(null);

	async function load() {
		try {
			scores = await listScores(data.account);
		} catch (cause) {
			console.error('Reading the scores on this device failed:', cause);
			works = false;
		}
		ready = true;
	}

	onMount(async () => {
		await load();
		if (!works) return;
		const shared = await takeShared().catch(() => []);
		if (shared.length) await add(shared);
		// The page and the viewer, so the scores open without a connection.
		if (scores.length) void keepViewers([OWN_SCORES.split('/').pop()!]).catch(() => {});
	});

	/** Each PDF is a score of its own; photos chosen together are the pages of one. */
	async function add(files: File[]) {
		const named = (file?: File): ScoreNames => ({ title: work?.title ?? (file ? titleFrom(file.name) : ''), composer: work?.composer ?? '', part: '' });
		const next: typeof waiting = [];
		const photos: File[] = [];
		for (const file of files) {
			if (!isPdfFile(file)) photos.push(file);
			else if (await isPdf(file)) next.push({ names: named(file), pdf: file });
			else showError(tx.problems.notPdf);
		}
		if (photos.length) {
			try {
				next.push({ names: named(), pdf: (await pagesPdf(photos)).pdf, photos: photos.length > 1 });
			} catch (cause) {
				console.error(cause);
				showError(tx.problems.badPhoto);
			}
		}
		editing = null;
		waiting = [...waiting, ...next];
	}

	/** The PDF with its pages in another order; null when it can't be done, and the member is told. */
	async function inOrder(file: ArrayBuffer, order: number[]): Promise<Blob | null> {
		try {
			const { cutPages, openPdf } = await import('#lib/music/board/pdf-pages.ts');
			return await cutPages(await openPdf(file), order);
		} catch (cause) {
			console.error('Putting the pages in order failed:', cause);
			showError(tx.problems.order);
			return null;
		}
	}

	async function saveNew(names: ScoreNames, order: number[] | null) {
		try {
			const pdf = order ? await inOrder(await waiting[0].pdf.arrayBuffer(), order) : waiting[0].pdf;
			if (!pdf) return;
			await addScore(data.account, names, pdf);
		} catch (cause) {
			console.error('Keeping a score failed:', cause);
			return showError(tx.problems.noRoom);
		}
		waiting = waiting.slice(1);
		await load();
		void keepViewers([OWN_SCORES.split('/').pop()!]).catch(() => {});
	}

	async function change(what: () => Promise<void>) {
		try {
			await what();
			editing = null;
			await load();
		} catch (cause) {
			console.error(cause);
			showError(tx.problems.failed);
		}
	}
	async function saveChanged(each: OwnScore, names: ScoreNames, order: number[] | null) {
		if (!order) return change(() => renameScore(each, names));
		const pdf = await readFile(each.id).then((file) => inOrder(file, order), () => (showError(tx.problems.failed), null));
		if (pdf) await change(() => reorderScore(each, names, pdf, order));
	}
	function remove(each: OwnScore) {
		if (confirm(tx.form.confirmRemove(each.title))) void change(() => removeScore(each.id));
	}

	const size = $derived.by(() => {
		const megabytes = scores.reduce((sum, each) => sum + each.bytes, 0) / 1024 / 1024;
		return tx.megabytes(new Intl.NumberFormat(config.locale, { maximumFractionDigits: megabytes < 10 ? 1 : 0 }).format(Math.max(0.1, megabytes)));
	});
</script>

{#if opened && (score || !ready)}
	{#if score}
		<!-- The viewer loads only once a score is opened. -->
		{#await import('#lib/components/own-scores/OwnScoreViewer.svelte') then { default: OwnScoreViewer }}
			{#key score.id}<OwnScoreViewer {score} practising={data.practising} />{/key}
		{:catch}
			<p class="msg error" role="alert">{t.practice.viewer.failed}</p>
		{/await}
	{:else}
		<Title title={tx.title} />
	{/if}
{:else}
	<Title title={tx.title} />
	<a class="back" href={data.features.drills ? '/ueben' : '/meine-noten'}><Icon name="back" size={18} />{data.features.drills ? t.drills.title : t.nav.myParts}</a>
	<PageHeader title={tx.title} lead={tx.lead} />

	<div class="page">
		{#if opened}<p class="msg info" role="status">{tx.gone}</p>{/if}
		{#if !works}
			<p class="msg error" role="alert">{tx.noStorage}</p>
		{:else}
			{#if editing}
				{@const each = editing}
				{#key each.id}
					<ScoreForm names={each} editing read={() => readFile(each.id)} onsave={(names, order) => saveChanged(each, names, order)} oncancel={() => (editing = null)} onremove={() => remove(each)} />
				{/key}
			{:else if waiting.length}
				{@const file = waiting[0].pdf}
				{#key waiting[0]}
					<ScoreForm names={waiting[0].names} editing={false} read={() => file.arrayBuffer()} sorting={waiting[0].photos} onsave={saveNew} oncancel={() => (waiting = waiting.slice(1))} />
				{/key}
			{/if}

			<section class="scores" aria-labelledby="own-list">
				<div class="top">
					<h2 id="own-list" class:sr-only={!scores.length}>{tx.list}</h2>
					<ScorePicker label={tx.add} ghost={scores.length > 0} onpick={add} />
				</div>
				{#if scores.length}
					<ul class="ui-list">
						{#each scores as each (each.id)}
							{@const sub = [each.composer, each.part].filter(Boolean).join(' · ')}
							<li>
								<a href={scoreHref(each.id)}>
									<strong>{each.title}</strong>
									{#if sub}<span class="ui-hint">{sub}</span>{/if}
								</a>
								<button type="button" class="edit" aria-label={tx.edit(each.title)} title={tx.edit(each.title)} onclick={() => (editing = each)}><Icon name="edit" size={18} /></button>
							</li>
						{/each}
					</ul>
				{/if}
				<p class="ui-hint">{#if scores.length}{tx.total(scores.length, size)}.{/if} {tx.onlyHere}</p>
			</section>

			<ImslpSearch bind:chosen={work} onpick={add} />
		{/if}
	</div>
{/if}

<style>
	.page,
	.scores {
		display: grid;
		gap: var(--space-5);
	}

	.scores {
		gap: var(--space-3);
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	p {
		margin: 0;
	}

	li {
		display: flex;
		align-items: center;
	}

	li a {
		display: grid;
		flex: 1;
		align-content: center;
		min-width: 0;
		min-height: 60px;
		padding: var(--space-2) var(--space-4);
		color: inherit;
	}

	li a:hover strong {
		color: var(--accent);
	}

	li strong {
		font-weight: 600;
	}

	.edit {
		display: grid;
		place-items: center;
		width: 52px;
		height: 60px;
		border: 0;
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}
</style>
