<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { enhance } from '$app/forms';
	import ComposerUsual from '#lib/components/ComposerUsual.svelte';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import RecordingChoices from '#lib/components/RecordingChoices.svelte';
	import WorkChoices from '#lib/components/WorkChoices.svelte';
	import WorkHero from '#lib/components/WorkHero.svelte';
	import { FormState } from '#lib/forms.svelte.ts';
	import { findRecordings, NoSearchesLeftError, recordingCell } from '#lib/find-recordings.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { FoundRecording } from '#lib/music/recording-match.ts';
	import { formatDuration } from '#lib/repertoire/duration.ts';
	import { searchWorks, WikidataBusyError, type WorkCandidate } from '#lib/music/wikidata.ts';
	import { splitSubtitle } from '#lib/music/piece-name.ts';
	import { bestOf, describeWork, titleOf, type Proposal } from '#lib/music/work-lookup.ts';
	import { similarPieces } from '#lib/repertoire/archive-edit.ts';
	import { listCompletions } from '#lib/repertoire/lists.ts';
	import { guardUnsaved } from '#lib/unsaved.svelte.ts';

	/**
	 * A new piece in two steps: type its name and pick the work, then check what was found and save
	 * it all at once. Without a match, or offline, the same form is there to fill in by hand.
	 */
	let { data, form } = $props();
	const tx = t.newPiece;
	const columns = t.sheet.pieces.columns;
	const saving = new FormState();

	const FIELDS = ['subtitle', 'composer', 'catalogue', 'arranger', 'genre', 'duration'] as const;
	type Field = 'title' | (typeof FIELDS)[number];
	// svelte-ignore state_referenced_locally
	const start = form?.values;
	// svelte-ignore state_referenced_locally
	let values = $state<Record<Field, string>>({
		title: start?.title ?? data.title,
		subtitle: start?.subtitle ?? '',
		composer: start?.composer ?? '',
		catalogue: start?.catalogue ?? '',
		arranger: start?.arranger ?? '',
		genre: start?.genre ?? '',
		duration: start?.duration ?? ''
	});
	/** Fields a suggestion filled, with its source: marked until someone types over them. */
	let marks = $state<Partial<Record<Field, Proposal['source']>>>({});
	/** The original's length: offered at its field, not filled in, since an arrangement is often shorter. */
	let length = $state<Proposal | null>(null);
	/** The second step: the form with everything in it. */
	let checking = $state(!!start);
	let portraitOf = $state(start?.composer ?? '');

	let works = $state<WorkCandidate[]>([]);
	/** What was searched for last, once the answer is there. */
	let searched = $state<string | null>(null);
	let busy = $state<'search' | 'work' | null>(null);
	let problem = $state('');
	let titleField: HTMLInputElement | undefined = $state();
	let checkCard: HTMLElement | undefined = $state();

	const split = $derived(values.subtitle.trim() ? undefined : splitSubtitle(values.title));
	const similar = $derived(values.title.trim().length > 2 ? similarPieces({ title: values.title, composer: values.composer }, data.pieces, 3) : []);
	const key = () => `${values.title.trim()} | ${values.composer.trim()}`;
	const say = (error: unknown) => (problem = error instanceof WikidataBusyError ? t.suggest.busy : tx.offline);

	async function search() {
		const asked = key();
		if (values.title.trim().length < 3 || asked === searched) return;
		busy = 'search';
		problem = '';
		try {
			const found = await searchWorks(values.title.trim(), values.composer.trim() || undefined);
			// Typed on meanwhile: that search's answer is the one that counts.
			if (asked !== key()) return;
			works = found;
			searched = asked;
		} catch (error) {
			if (asked !== key()) return;
			works = [];
			searched = asked;
			say(error);
		} finally {
			if (busy === 'search' && asked === key()) busy = null;
		}
	}

	// Searches once typing pauses; Wikidata is strict about how often it is asked.
	let awake = $state(false);
	onMount(() => (awake = true));
	$effect(() => {
		if (!awake || checking || values.title.trim().length < 3 || key() === searched) return;
		const timer = setTimeout(search, 700);
		return () => clearTimeout(timer);
	});

	/** Recordings of the piece, looked for once its name is settled; the best one is chosen when it clearly fits. */
	let recordings = $state<FoundRecording[]>([]);
	let recording = $state('');
	let listening = $state<'busy' | 'none' | 'spent' | 'failed' | null>(null);
	const heard = $derived(recordings.find(({ id }) => id === recording));
	let listenKey = '';
	async function listen() {
		if (!data.recordings || !values.title.trim()) return;
		const asked = [values.title, values.composer, values.arranger].join('|');
		if (asked === listenKey) return;
		listenKey = asked;
		listening = 'busy';
		try {
			const found = await findRecordings(values);
			if (asked !== listenKey) return;
			recordings = found;
			listening = found.length ? null : 'none';
		} catch (error) {
			if (asked !== listenKey) return;
			recordings = [];
			listenKey = '';
			listening = error instanceof NoSearchesLeftError ? 'spent' : 'failed';
		}
		choose(recordings.find(({ fits }) => fits));
	}
	/** Its length goes along into "Dauer", unless someone typed one or the arrangement is another. */
	function choose(found: FoundRecording | undefined) {
		recording = found?.id ?? '';
		if (values.duration.trim() && marks.duration !== 'youtube') return;
		values.duration = found?.lengthFits ? formatDuration(found.seconds) : '';
		if (values.duration) marks.duration = 'youtube';
		else delete marks.duration;
	}

	async function check() {
		checking = true;
		void listen();
		await tick();
		checkCard?.focus();
	}

	/** Into the empty fields and those an earlier pick filled; what someone typed stays. */
	async function pick(work: WorkCandidate) {
		busy = 'work';
		problem = '';
		try {
			const title = titleOf(work.label);
			const { proposals } = await describeWork(work.id, { title, composer: values.composer, genres: data.genres, knownComposers: data.composers });
			for (const field of Object.keys(marks) as Field[]) values[field] = '';
			marks = {};
			listenKey = '';
			values.title = title;
			length = null;
			for (const found of bestOf(proposals)) {
				if (found.field === 'duration') length = found;
				if (!found.sure || !(FIELDS as readonly string[]).includes(found.field)) continue;
				const field = found.field as Field;
				// The composer typed to narrow the search becomes the full name of the work's.
				if (values[field].trim() && field !== 'composer') continue;
				values[field] = found.value;
				marks[field] = found.source;
			}
			portraitOf = values.composer;
			await check();
		} catch (error) {
			say(error);
		} finally {
			busy = null;
		}
	}

	async function byHand() {
		// Nothing of a work picked before belongs to this piece.
		for (const field of Object.keys(marks) as Field[]) values[field] = '';
		marks = {};
		listenKey = '';
		length = null;
		portraitOf = values.composer;
		await check();
	}

	async function back() {
		checking = false;
		await tick();
		titleField?.focus();
	}

	guardUnsaved(() => checking && !saving.busy);
	const LISTS: Partial<Record<Field, { id: string; options: () => string[] }>> = {
		composer: { id: 'new-composers', options: () => data.composers },
		arranger: { id: 'new-arrangers', options: () => data.arrangers },
		genre: { id: 'new-genres', options: () => data.genres }
	};
</script>

<Title title={tx.title} />
<Crumbs items={[{ href: '/stuecke', label: t.pieces.title }]} />
<PageHeader title={tx.title} lead={checking ? tx.checkLead : tx.lead} />

{#snippet alreadyThere()}
	{#if similar.length}
		<div class="there" role="status">
			<p><Icon name="alert" size={16} />{tx.similar}</p>
			<ul>
				{#each similar as piece (piece.id)}
					<li><a href="/stuecke/{encodeURIComponent(piece.id)}">{[piece.title, piece.composer].filter(Boolean).join(' · ')}</a></li>
				{/each}
			</ul>
		</div>
	{/if}
{/snippet}

{#if !checking}
	<form class="ui-card search" onsubmit={(event) => (event.preventDefault(), void search())}>
		<label class="field big">
			{tx.which}
			<!-- svelte-ignore a11y_autofocus -->
			<input bind:this={titleField} bind:value={values.title} maxlength="200" placeholder={tx.whichHint} autocomplete="off" autofocus />
		</label>
		<label class="field">
			{tx.composerOptional}
			<input bind:value={values.composer} maxlength="200" list="new-composers" autocomplete="off" />
		</label>
	</form>
	{@render alreadyThere()}

	<div class="results" aria-busy={!!busy}>
		<p class="state" role="status">
			{#if busy === 'work'}{tx.loadingWork}{:else if busy === 'search'}{t.suggest.searching}{:else if problem}{problem}{:else if searched && !works.length}{tx.nothing}{:else if works.length}{tx.pick}{/if}
		</p>
		{#if values.title.trim()}
			<WorkChoices {works} {pick} none={byHand} noneLabel={works.length ? tx.noneOfThem : tx.byHand(values.title.trim())} busy={busy === 'work'} />
		{/if}
	</div>
{:else}
	<section class="ui-card check" aria-label={values.title || tx.title} tabindex="-1" bind:this={checkCard}>
		<WorkHero title={values.title} subtitle={values.subtitle} composer={values.composer} catalogue={values.catalogue} genre={values.genre} {portraitOf} />
		<form method="POST" use:enhance={saving.submit()}>
			{#if form?.archiveError}<p class="msg error wide" role="alert">{form.archiveError}</p>{/if}
			<label class="field wide">
				{columns.title}
				<input name="title" required maxlength="200" bind:value={values.title} autocomplete="off" />
			</label>
			{#if similar.length}<div class="wide">{@render alreadyThere()}</div>{/if}
			{#each FIELDS as field (field)}
				<label class="field" class:wide={field === 'subtitle'} class:suggested={!!marks[field]} oninput={() => delete marks[field]}>
					{columns[field]}
					<input
						name={field}
						maxlength="1000"
						bind:value={values[field]}
						list={LISTS[field]?.id}
						aria-label={columns[field]}
						placeholder={field === 'duration' ? t.pieceEditor.durationHint : undefined}
						autocomplete="off"
						onchange={() => {
							if (field === 'composer') portraitOf = values.composer;
							if (field === 'composer' || field === 'arranger') void listen();
						}}
					/>
					{#if field === 'subtitle' && split}
						<small class="offer">
							{t.pieceEditor.splitOffer(split.title, split.subtitle)}
							<button class="btn ghost small" type="button" onclick={() => split && Object.assign(values, split)}>{t.pieceEditor.split}</button>
						</small>
					{/if}
					{#if field === 'composer'}<ComposerUsual value={values.composer} use={(name) => (values.composer = portraitOf = name)} />{/if}
					{#if marks[field]}<small class="mark"><Icon name="sparkle" size={14} />{tx.from(t.suggest.sources[marks[field]])}</small>{/if}
					{#if field === 'duration' && length && !marks.duration && values.duration !== length.value}
						<small class="offer">
							{tx.originalLength(length.value, t.suggest.sources[length.source])}
							<button class="btn ghost small" type="button" onclick={() => length && (values.duration = length.value)}>{t.suggest.apply}</button>
						</small>
					{/if}
				</label>
			{/each}
			{#if data.recordings}
				<div class="wide" aria-busy={listening === 'busy'}>
					{#if recordings.length}
						<RecordingChoices {recordings} chosen={recording} choose={(id) => choose(recordings.find((each) => each.id === id))} />
					{:else if listening}
						<p class="ui-hint" role="status">{{ busy: t.suggest.searchingRecordings, none: t.suggest.noRecordings, spent: t.suggest.youtubeSpent, failed: t.suggest.videoFailed }[listening]}</p>
					{/if}
					{#if heard}<input type="hidden" name="recording" value={recordingCell(heard)} />{/if}
				</div>
			{/if}
			<div class="actions wide">
				{#if data.canAddMusic}
					<button class="btn" name="withFolder" value="1" disabled={saving.busy}><Icon name="folder" size={16} />{tx.saveWithMusic}</button>
					<button class="btn secondary" disabled={saving.busy}>{tx.saveOnly}</button>
				{:else}
					<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{tx.save}</button>
				{/if}
				<button class="btn ghost" type="button" onclick={back} disabled={saving.busy}><Icon name="back" size={16} />{tx.back}</button>
			</div>
			{#if data.canAddMusic}<p class="ui-hint wide">{tx.musicHint}</p>{/if}
		</form>
	</section>
{/if}

{#each Object.entries(LISTS) as [field, list] (list.id)}
	<datalist id={list.id}>
		{#each listCompletions(values[field as Field], list.options()) as option (option)}<option value={option}></option>{/each}
	</datalist>
{/each}

<style>
	.search {
		display: grid;
		gap: var(--space-4);
	}

	.big input {
		padding: var(--space-3) var(--space-4);
		font-size: var(--text-xl);
	}

	@media (min-width: 700px) {
		.search {
			grid-template-columns: 2fr 1fr;
			align-items: end;
		}

		.search input {
			height: 54px;
		}
	}

	.there {
		margin-top: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-m);
		background: color-mix(in oklab, var(--warn) 12%, transparent);
	}

	.wide .there {
		margin-top: 0;
	}

	.there p {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-weight: 600;
	}

	.there ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.there a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.state {
		min-height: 1.5em;
		margin: var(--space-5) 0 var(--space-2) var(--space-1);
		color: var(--text-muted);
	}

	.check {
		padding: 0;
		overflow: hidden;
	}

	.check:focus {
		outline: 0;
	}

	.check form {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
		gap: var(--space-4);
		padding: var(--space-5);
	}

	.wide {
		grid-column: 1 / -1;
	}

	.field {
		align-content: start;
	}

	.suggested input {
		border-color: var(--accent);
	}

	.mark,
	.offer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}

	.mark {
		color: var(--accent);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	p.ui-hint {
		margin: 0;
	}

	@media (max-width: 520px) {
		.actions .btn {
			width: 100%;
			justify-content: center;
		}
	}
</style>
