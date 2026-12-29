<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import StaffPicker from '#lib/components/from-score/StaffPicker.svelte';
	import StripView from '#lib/components/from-score/StripView.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import InstrumentSelect from '#lib/components/InstrumentSelect.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import PieceEditTabs from '#lib/components/piece-page/PieceEditTabs.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { settledKeys } from '#lib/music/part-cut.ts';
	import type { FoundPage } from '#lib/music/part-paper.ts';
	import { erased, type Strip } from '#lib/music/part-strip.ts';
	import type { OpenScore } from '#lib/music/score-reader.ts';
	import { choices as choose, mended, type Pick } from '#lib/music/staff-choice.ts';
	import { OFFER_MAX_BYTES, OFFER_MAX_PAGES, OFFERS_URL } from '#lib/offers/offers.ts';

	/**
	 * A part the archive lacks, cut out of the score: tap the instrument's staff once, look through
	 * the lines, and it is a PDF. All in the browser; only the finished part is sent.
	 */
	let { data } = $props();
	const tx = t.fromScore;
	type Line = Strip | { rest: number };

	let fileId = $state(untrack(() => data.scores[0]?.id ?? ''));
	let instrument = $state(untrack(() => data.instrument));
	let number = $state(untrack(() => data.number));
	const part = $derived([instrument, ['', 'I', 'II', 'III', 'IV'][Number(number)] ?? ''].filter(Boolean).join(' '));

	let busy = $state('');
	let problem = $state('');
	let sent = $state('');
	let score: OpenScore | null = null;
	let pages = $state.raw<FoundPage[]>([]);
	let picks = $state.raw<ReadonlyMap<number, Pick>>(new Map());
	let lines = $state.raw<Line[]>([]);
	let larger = $state(true);
	/** Stands for the run that may go on; another one or leaving the page ends it. */
	let run = 0;

	/** The number of each page's first system in the whole score. */
	const firsts = $derived(pages.map((_, i) => pages.slice(0, i).reduce((sum, page) => sum + page.systems.length, 0)));
	const chosen = $derived(choose(pages.flatMap((page) => page.systems.map((system) => system.length)), picks));
	const unsure = $derived(chosen.flatMap(({ sure }, i) => (sure ? [] : [i])));

	const close = () => {
		void score?.destroy();
		score = null;
	};
	onDestroy(() => {
		run++;
		close();
	});

	async function open() {
		const mine = ++run;
		[problem, sent, pages, picks, lines] = ['', '', [], new Map(), []];
		close();
		busy = t.pieceFolder.board.reading;
		try {
			const [{ openScore }, { findStaves }] = await Promise.all([import('#lib/music/score-reader.ts'), import('#lib/music/part-paper.ts')]);
			const opened = await openScore(fileId);
			if (mine !== run) return void opened.destroy();
			score = opened;
			const found: FoundPage[] = [];
			for (let page = 1; page <= opened.doc.numPages; page++) {
				busy = tx.reading(page, opened.doc.numPages);
				found.push(await findStaves(opened, page));
				if (mine !== run) return;
			}
			const systems = mended(found.map((page) => page.systems));
			pages = found.map((page, i) => ({ ...page, systems: systems[i] })).filter((page) => page.systems.length);
			if (!pages.length) problem = tx.noStaves;
		} catch (cause) {
			console.error('Reading the score failed:', cause);
			if (mine === run) problem = tx.cantOpen;
		} finally {
			if (mine === run) busy = '';
		}
	}

	function stop() {
		run++;
		busy = '';
	}

	function pick(system: number, staff: Pick) {
		const looking = picks.size > 0 && !chosen[system].sure;
		picks = new Map(picks).set(system, staff);
		// What was cut before no longer fits.
		lines = [];
		// On to the next one to look at.
		if (looking) void toNext();
	}

	async function toNext() {
		await tick();
		if (unsure.length) document.getElementById(`system-${unsure[0]}`)?.scrollIntoView({ block: 'center' });
	}

	async function cut() {
		// A wrong staff would put another instrument's notes into the part.
		if (!score || unsure.length) return void toNext();
		const mine = ++run;
		problem = '';
		try {
			const { cutPage } = await import('#lib/music/part-paper.ts');
			const made: Line[] = [];
			for (const [i, page] of pages.entries()) {
				busy = tx.cutting(i + 1, pages.length);
				made.push(...(await cutPage(score, page, page.systems.map((_, n) => chosen[firsts[i] + n].staff ?? null))));
				if (mine !== run) return;
			}
			const keys = settledKeys(made.flatMap((line) => ('rest' in line ? [] : [line.key])));
			let at = 0;
			before = [];
			lines = made.map((line) => ('rest' in line ? line : { ...line, key: keys[at++] }));
		} catch (cause) {
			console.error('Cutting the part failed:', cause);
			if (mine === run) problem = tx.cutFailed;
		} finally {
			if (mine === run) busy = '';
		}
	}

	/** The lines as they were before each change, for "Rückgängig"; they share what didn't change. */
	let before = $state.raw<Line[][]>([]);
	const MOST_UNDO = 30;
	let erasing = $state(false);
	function change(i: number, line: Line) {
		before = [...before.slice(1 - MOST_UNDO), lines];
		lines = lines.map((each, n) => (n === i ? line : each));
	}
	function undo() {
		lines = before.at(-1) ?? lines;
		before = before.slice(0, -1);
	}
	const toggle = (i: number, strip: Strip, word: number) => change(i, { ...strip, words: strip.words.map((each, n) => (n === word ? { ...each, kept: !each.kept } : each)) });

	async function make() {
		const { printPart } = await import('#lib/music/part-paper.ts');
		return printPart(lines, { part, title: data.piece.title, composer: data.piece.composer, source: tx.source, rest: tx.rest, page: tx.pageOf }, { larger });
	}

	async function finish(work: () => Promise<void>) {
		if (!instrument) return void (problem = tx.partNeeded);
		problem = '';
		busy = tx.making;
		try {
			await work();
		} catch (cause) {
			console.error('Finishing the part failed:', cause);
			problem = tx.cutFailed;
		} finally {
			busy = '';
		}
	}

	const view = () =>
		finish(async () => {
			const { pdf } = await make();
			const link = document.createElement('a');
			link.href = URL.createObjectURL(pdf);
			link.download = `${data.piece.title} - ${part}.pdf`;
			link.click();
			setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
		});

	const send = () =>
		finish(async () => {
			const { pdf, pages: count } = await make();
			if (count > OFFER_MAX_PAGES) return void (problem = t.offers.problems.tooMany(OFFER_MAX_PAGES));
			if (pdf.size > OFFER_MAX_BYTES) return void (problem = t.offers.problems.tooLarge(OFFER_MAX_BYTES / 1024 / 1024));
			busy = t.offers.sending;
			const query = new URLSearchParams({ stueck: data.piece.id, instrument, nummer: number, hinweis: tx.source });
			const response = await fetch(`${OFFERS_URL}?${query}`, { method: 'POST', headers: { 'content-type': 'application/pdf', accept: 'application/json' }, body: pdf });
			const answer = (await response.json().catch(() => null)) as { part?: string; message?: string } | null;
			if (response.ok && answer?.part) sent = answer.part;
			else problem = (response.status < 500 || response.status === 507) && answer?.message ? answer.message : t.offers.problems.failed;
		});
</script>

<Title title={tx.title} />
<PieceEditTabs piece={data.piece} current="noten" />
<PageHeader title={tx.title} lead={tx.lead} />

{#if !data.scores.length}
	<p class="msg info">{tx.noScore}</p>
{:else}
	<form
		class="ui-card start"
		onsubmit={(event) => {
			event.preventDefault();
			void open();
		}}
	>
		{#if data.scores.length > 1}
			<label class="field">
				{tx.score}
				<select bind:value={fileId}>
					{#each data.scores as { id, name } (id)}<option value={id}>{name}</option>{/each}
				</select>
			</label>
		{/if}
		<label class="field">
			{tx.instrument}
			<InstrumentSelect name="instrument" required bind:value={instrument} common={data.common} groups={[{ names: data.instruments }]} />
		</label>
		<label class="field">
			{tx.number}
			<select bind:value={number}>
				<option value="">–</option>
				{#each ['I', 'II', 'III', 'IV'] as label, i (label)}<option value={String(i + 1)}>{label}</option>{/each}
			</select>
		</label>
		<button class="btn" class:secondary={pages.length} disabled={!!busy}><Icon name="music" size={16} />{tx.open}</button>
	</form>

	{#if pages.length}
		<section aria-labelledby="pick-title">
			<h2 id="pick-title">{tx.pickTitle}</h2>
			<p class="ui-hint">{picks.size ? tx.pickMore : tx.pickLead}</p>
			<div class="pages">
				{#each pages as page, i (page.number)}
					<StaffPicker {page} first={firsts[i]} choices={chosen} onpick={pick} />
				{/each}
			</div>
			{#if picks.size}
				<div class="bar">
					{#if unsure.length}
						<button type="button" class="open" onclick={toNext}>{tx.toCheck(unsure.length)}</button>
					{:else}
						<span class="done"><Icon name="check" size={16} />{tx.allSure}</span>
					{/if}
					<button class="btn" type="button" disabled={!!busy || unsure.length > 0} onclick={cut}><Icon name="parts" size={16} />{tx.make}</button>
				</div>
			{/if}
		</section>
	{/if}

	{#if lines.length}
		<section aria-labelledby="check-title">
			<h2 id="check-title">{tx.checkTitle}</h2>
			<p class="ui-hint">{tx.checkLead}</p>
			<div class="tools">
				<label class="check"><input type="checkbox" bind:checked={erasing} />{tx.erase}</label>
				{#if before.length}<button class="btn ghost small" type="button" onclick={undo}>{tx.undo}</button>{/if}
			</div>
			{#if erasing}<p class="ui-hint">{tx.eraseHint}</p>{/if}
			<ol class="lines">
				{#each lines as line, i (i)}
					<li>
						{#if 'rest' in line}
							<label class="rest">
								{tx.restBars}
								<input type="number" min="1" max="999" value={line.rest} onchange={(event) => change(i, { rest: Math.max(1, Math.round(Number(event.currentTarget.value)) || 1) })} />
							</label>
						{:else}
							<StripView strip={line} n={i + 1} {erasing} onword={(word) => toggle(i, line, word)} onerase={(box) => change(i, erased(line, box))} />
						{/if}
					</li>
				{/each}
			</ol>
		</section>
		<section class="ui-card finish" aria-labelledby="finish-title">
			<h2 id="finish-title">{tx.finishTitle}</h2>
			<label class="check"><input type="checkbox" bind:checked={larger} />{tx.larger}</label>
			<p class="ui-hint">{tx.transpose}</p>
			<div class="actions">
				{#if data.takesUpload}<button class="btn" type="button" disabled={!!busy} onclick={send}><Icon name="up" size={16} />{tx.send}</button>{/if}
				<button class="btn" class:secondary={data.takesUpload} type="button" disabled={!!busy} onclick={view}><Icon name="download" size={16} />{tx.view}</button>
			</div>
		</section>
	{/if}

	<div class="status" aria-live="polite">
		{#if busy}
			<p class="msg info" role="status">
				{busy}
				{#if !pages.length}<button class="btn ghost small" type="button" onclick={stop}>{tx.stop}</button>{/if}
			</p>
		{:else if problem}
			<p class="msg error" role="alert">{problem}</p>
		{:else if sent}
			<p class="msg ok" role="status"><Icon name="check" size={16} /><span>{tx.sent(sent)} <a href="/meldungen">{tx.toReports}</a></span></p>
		{/if}
	</div>
{/if}

<style>
	.start {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
		align-items: end;
		gap: var(--space-3);
		margin-bottom: var(--space-5);
	}

	section {
		margin-bottom: var(--space-6);
	}

	h2 {
		margin: 0 0 var(--space-1);
		font-size: var(--text-lg);
	}

	section > p {
		margin: 0 0 var(--space-3);
	}

	.pages {
		display: grid;
		gap: var(--space-4);
	}

	/* Stays in sight while looking through a long score. */
	.bar {
		position: sticky;
		z-index: 2;
		bottom: var(--space-3);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		margin-top: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		background: var(--surface);
		box-shadow: var(--shadow-raised);
	}

	@media (max-width: 720px) {
		.bar {
			bottom: calc(var(--tabbar-height) + var(--space-2) + env(safe-area-inset-bottom));
		}
	}

	.open {
		padding: var(--space-1) 0;
		border: 0;
		background: none;
		font: inherit;
		cursor: pointer;
		color: var(--warn);
		font-weight: 600;
		text-decoration: underline;
	}

	.done {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--ok);
		font-weight: 600;
	}

	.lines {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.lines li {
		min-width: 0;
		padding: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-s);
		background: white;
	}

	.lines li:has(.rest) {
		background: var(--surface);
	}

	.rest {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 600;
	}

	.rest input {
		width: 6rem;
	}

	.finish {
		display: grid;
		gap: var(--space-3);
	}

	.finish > * {
		margin: 0;
	}

	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-3);
	}

	.check {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.status .msg {
		margin: 0;
	}
</style>
