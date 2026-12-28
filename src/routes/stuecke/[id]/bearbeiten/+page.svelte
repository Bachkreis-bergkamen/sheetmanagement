<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import { guardUnsaved } from '#lib/unsaved.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { config } from '#lib/config/index.ts';
	import { eventDay } from '#lib/repertoire/dates.ts';
	import { fillRecordingLengths, parseRecordings, recordingsTotal, tidyRecordings } from '#lib/repertoire/recordings.ts';
	import { formatDuration, parseDuration } from '#lib/repertoire/duration.ts';
	import { videoLength } from '#lib/video-length.ts';
	import { untrack } from 'svelte';
	import { listCompletions, splitList } from '#lib/repertoire/lists.ts';
	import { gapsFor, type DetailGap } from '#lib/repertoire/details.ts';
	import ComposerUsual from '#lib/components/ComposerUsual.svelte';
	import { composerLine, contentsComposers, SHOWN_COMPOSERS } from '#lib/repertoire/contents.ts';
	import Icon from '#lib/components/Icon.svelte';
	import InstrumentationField from '#lib/components/InstrumentationField.svelte';
	import FactsField from '#lib/components/FactsField.svelte';
	import { splitSubtitle } from '#lib/music/piece-name.ts';
	import { maxLength } from '#lib/repertoire/piece-edit.ts';
	import PieceEditTabs from '#lib/components/piece-page/PieceEditTabs.svelte';
	import PieceSuggestions from '#lib/components/PieceSuggestions.svelte';
	import Title from '#lib/components/Title.svelte';

	let { data, form } = $props();
	const saving = new FormState();
	// After a refused save, the form keeps what was typed.
	const values = $derived(form?.values ?? (data.state === 'ready' ? data.values : undefined));
	// The form's own copy, so a suggestion can be taken over before saving.
	let current = $state<Record<string, string>>({});
	/**
	 * Fields a suggestion filled, with where it came from and what stood there before: marked until
	 * someone confirms, undoes or types over it, so a found value isn't saved unseen.
	 */
	let marks = $state<Record<string, { source: string; before: string }>>({});
	$effect.pre(() => {
		current = { ...(values ?? {}) };
		// After a save the marks go; after a refused one they stay with what was typed.
		if (!form?.message) marks = {};
	});
	// A suggestion for a field under "Weitere Angaben" opens it, so the change shows.
	const apply = (field: string, value: string, source: string) => {
		marks[field] = { source, before: marks[field]?.before ?? current[field] ?? '' };
		current[field] = value;
		if (!mainNames.has(field)) moreOpen = true;
	};
	const undo = (field: string) => {
		current[field] = marks[field].before;
		delete marks[field];
	};
	/** A subtitle still standing in the title: offered to move to its own field. */
	const split = $derived((current.subtitle ?? '').trim() ? undefined : splitSubtitle(current.title ?? ''));
	const markCount = $derived(Object.keys(marks).length);
	// The Hörbeispiel's length, asked as soon as a YouTube link is in (#133): offered next to the
	// link, not filled in, since a recording is rarely the orchestra's own length.
	let video = $state<{ id: string; length: string } | null>(null);
	// With several Hörbeispiele (movements, versions), the first one's.
	const firstVideo = (text: string | undefined) => parseRecordings(text)[0]?.youtube;
	const recordingId = $derived(data.videoLength ? firstVideo(current.recording) : undefined);
	$effect(() => {
		const id = recordingId;
		if (!id) return;
		// The saved link of a piece that has its duration needs no asking.
		if (untrack(() => video?.id === id || (id === firstVideo(values?.recording) && !!(current.duration ?? '').trim()))) return;
		const timer = setTimeout(() => {
			videoLength(id)
				.then((length) => {
					if (length) video = { id, length };
				})
				.catch(() => {});
		}, 400);
		return () => clearTimeout(timer);
	});
	const offerLength = $derived(
		!!video && video.id === recordingId && (current.duration ?? '').trim() !== video.length && !(data.state === 'ready' && (data.missing as string[]).includes('duration'))
	);
	// Several Hörbeispiele (movements, versions): each one's length, and all together as the Dauer.
	const recordings = $derived(parseRecordings(current.recording));
	const hasDuration = $derived(!(data.state === 'ready' && (data.missing as string[]).includes('duration')));
	const canFillLengths = $derived(!!data.videoLength && recordings.length > 1 && recordings.some((r) => r.youtube && !r.seconds));
	const total = $derived(recordings.length > 1 ? recordingsTotal(recordings) : undefined);
	const offerTotal = $derived(!!total && hasDuration && (current.duration ?? '').trim() !== formatDuration(total));
	let filling = $state(false);
	async function fillLengths() {
		filling = true;
		try {
			const ids = [...new Set(recordings.flatMap((r) => (r.youtube && !r.seconds ? [r.youtube] : [])))];
			const found = await Promise.all(ids.map(async (id) => [id, parseDuration((await videoLength(id).catch(() => null)) ?? '')] as const));
			const lengths = new Map(found.flatMap(([id, seconds]) => (seconds ? [[id, seconds] as const] : [])));
			if (lengths.size) apply('recording', fillRecordingLengths(current.recording ?? '', lengths), t.suggest.sources.youtube);
		} finally {
			filling = false;
		}
	}
	guardUnsaved(() => !saving.busy && !!values && Object.keys(current).some((key) => (current[key] ?? '') !== (values[key as keyof typeof values] ?? '')));
	/** Today in the orchestra's time zone, as the sheet writes dates: "2026-10-21". */
	const today = () => eventDay({ start: new Date().toISOString(), allDay: false }, config.timeZone);

	const columns = t.sheet.pieces.columns;
	const FIELDS = [
		{ name: 'title', wide: true, required: true },
		{ name: 'subtitle', wide: true, placeholder: t.pieceEditor.subtitleHint },
		{ name: 'composer', list: 'composers', placeholder: t.pieceEditor.composerHint },
		{ name: 'composerFull', placeholder: t.pieceEditor.composerFullHint },
		{ name: 'catalogue' },
		{ name: 'arranger', list: 'arrangers', placeholder: t.pieceEditor.listHint },
		{ name: 'genre', list: 'genres', placeholder: t.pieceEditor.listHint },
		{ name: 'difficulty' },
		{ name: 'duration', placeholder: t.pieceEditor.durationHint },
		{ name: 'publisher', list: 'publishers', placeholder: t.pieceEditor.publisherHint },
		{ name: 'reviewedAt', placeholder: t.pieceEditor.reviewedHint },
		{ name: 'instrumentation', wide: true },
		// Text, not url: "keins" says there is none. One link per line, a name before each: "1. Satz https://…".
		{ name: 'recording', wide: true, placeholder: t.pieceEditor.recordingHint }
	] as const;
	// Fields for columns the sheet doesn't have yet stay hidden until setup adds them.
	const fields = $derived(FIELDS.filter((field) => data.state !== 'ready' || !(data.missing as string[]).includes(field.name)));
	// A medley: with "Komponist" empty, the composers of its songs stand there, shortened.
	const hasContents = $derived(data.state === 'ready' && !(data.missing as string[]).includes('contents'));
	const fromContents = $derived(contentsComposers(current.contents));
	// "Wissenswertes" (#411): hidden like the other columns until setup adds it.
	const hasFacts = $derived(data.state === 'ready' && !(data.missing as string[]).includes('facts'));
	// A long list typed by hand that the songs already name: offered to leave to them.
	const canFollowContents = $derived(!!fromContents && splitList(current.composer).length > SHOWN_COMPOSERS);
	// A short form (#185): what most edits need up top, the rest under "Weitere Angaben". Working
	// through "Angaben ergänzen", the field that list is about comes up top too.
	const GAP_FIELDS: Record<DetailGap, string> = { composer: 'composer', genre: 'genre', recording: 'recording', catalogue: 'catalogue' };
	const mainNames = $derived(new Set(['title', 'subtitle', 'composer', 'instrumentation', ...(data.list ? gapsFor(data.list.filter).map((gap) => GAP_FIELDS[gap]) : [])]));
	const mainFields = $derived(fields.filter((field) => mainNames.has(field.name)));
	const moreFields = $derived(fields.filter((field) => !mainNames.has(field.name)));
	/** How many of the fields below are filled, so a closed section still says there's something in it. */
	const moreFilled = $derived(
		[...moreFields.map((field) => field.name), ...(hasContents ? ['contents'] : []), ...(hasFacts ? ['facts'] : []), 'notes'].filter((name) => (current[name] ?? '').trim()).length
	);
	let moreOpen = $state(false);
	// "Wissenswertes ergänzen" on the piece page links here: open the section, on to the field.
	$effect(() => {
		const field = location.hash === '#facts' && hasFacts ? '#facts' : location.hash === '#medley-inhalt' && hasContents ? '#medley-inhalt' : null;
		if (!field) return;
		moreOpen = true;
		requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(`${field} textarea`)?.focus());
	});
	// A refused save may be about a field down there.
	$effect.pre(() => {
		if (form?.message) moreOpen = true;
	});
	const missingNames = $derived(data.state === 'ready' ? data.missing.map((column) => columns[column]).join(', ') : '');
</script>

<Title title={t.pieceEditor.title(data.piece.title)} />

<PieceEditTabs piece={data.piece} current="bearbeiten" />
<h1>{t.pieceEditor.title(data.piece.title)}</h1>

{#if data.state === 'not-in-sheet' || !values}
	<p class="msg info">{t.pieceEditor.notInSheet}</p>
{:else}
	{#if data.piece.folderName}<p class="lead"><Icon name="folder" size={14} />{data.piece.folderName}. {t.pieceEditor.lead}</p>{/if}
	{#if form?.message}<p class="msg error" role="alert">{form.message}</p>{/if}

	{#if data.list}
		<p class="msg info">{t.details.working(t.details.filters[data.list.filter], data.list.open)}</p>
	{/if}

	<div class="layout">
	<form
		method="POST"
		use:enhance={saving.submit()}
	>
		<input type="hidden" name="version" value={data.version} />
		{#snippet input(field: (typeof FIELDS)[number])}
		{#if field.name === 'instrumentation'}
			<!-- The instrument picker, as on the profile; the sheet keeps it as text (#249). -->
			<div class="field wide" class:suggested={!!marks.instrumentation} oninput={() => delete marks.instrumentation} onchange={() => delete marks.instrumentation}>
				<InstrumentationField name="instrumentation" label={columns.instrumentation} bind:value={current.instrumentation} instruments={data.instruments} sheets={data.sheets} fromParts={data.fromParts} />
				{#if marks.instrumentation}{@render mark('instrumentation')}{/if}
			</div>
		{:else}
		<label class="field" class:wide={'wide' in field || field.name === 'composer'} class:suggested={!!marks[field.name]} oninput={() => delete marks[field.name]}>
			{columns[field.name]}
			<span class="input">
				{#if field.name === 'recording'}
					<textarea
						name="recording"
						rows={Math.min(8, Math.max(1, (current.recording ?? '').split('\n').length))}
						bind:value={current.recording}
						placeholder={field.placeholder}
						maxlength="4000"
						autocomplete="off"
						spellcheck="false"
						onblur={() => (current.recording = tidyRecordings(current.recording ?? '') ?? current.recording)}
					></textarea>
				{:else}
				<input
					name={field.name}
					type="text"
					bind:value={current[field.name]}
					list={'list' in field ? `${field.list}-list` : undefined}
					aria-label={field.name === 'composer' ? columns.composer : undefined}
					required={'required' in field}
					placeholder={field.name === 'composer' && fromContents ? t.pieceEditor.composerFromContents(composerLine(fromContents) ?? '') : 'placeholder' in field ? field.placeholder : undefined}
					maxlength="1000"
					autocomplete="off"
				/>
				{/if}
				{#if field.name === 'composer' && canFollowContents}
					<button class="btn ghost small" type="button" title={t.pieceEditor.useContentsComposersHint} onclick={() => (current.composer = '')}>
						{t.pieceEditor.useContentsComposers}
					</button>
				{:else if field.name === 'reviewedAt'}
					<button class="btn ghost small" type="button" onclick={() => (current.reviewedAt = today())}>{t.pieceEditor.today}</button>
				{:else if field.name === 'recording'}
					<button class="btn ghost small" type="button" title={t.pieceEditor.noRecordingHint} onclick={() => (current.recording = t.sheetValues.noRecording)}>
						{t.pieceEditor.noRecording}
					</button>
				{/if}
			</span>
			{#if field.name === 'subtitle' && split}
				<span class="note">
					{t.pieceEditor.splitOffer(split.title, split.subtitle)}
					<button class="btn ghost small" type="button" onclick={() => split && Object.assign(current, split)}>{t.pieceEditor.split}</button>
				</span>
			{/if}
			{#if field.name === 'composer'}<ComposerUsual value={current.composer} use={(name) => (current.composer = name)} />{/if}
			{#if marks[field.name]}{@render mark(field.name)}{/if}
			{#if field.name === 'recording' && canFillLengths}
				<span class="note">
					<button class="btn ghost small" type="button" disabled={filling} title={t.pieceEditor.fillLengthsHint} onclick={fillLengths}>
						<Icon name="sparkle" size={14} />{t.pieceEditor.fillLengths}
					</button>
				</span>
			{/if}
			{#if field.name === 'recording' && offerTotal && total}
				<span class="note">
					{t.pieceEditor.totalLength(formatDuration(total))}
					<button class="btn ghost small" type="button" onclick={() => total && apply('duration', formatDuration(total), t.suggest.sources.recordings)}>{t.pieceEditor.useVideoLength}</button>
				</span>
			{:else if field.name === 'recording' && recordings.length < 2 && offerLength && video}
				<span class="note">
					{t.pieceEditor.videoLength(video.length)}
					<button class="btn ghost small" type="button" onclick={() => video && apply('duration', video.length, t.suggest.sources.youtube)}>{t.pieceEditor.useVideoLength}</button>
				</span>
			{/if}
		</label>
		{/if}
		{/snippet}
		{#snippet mark(name: string)}
			<span class="note mark">
				<Icon name="sparkle" size={14} />{t.pieceEditor.suggested(marks[name].source)}
				<button class="btn ghost small" type="button" onclick={() => delete marks[name]}>{t.pieceEditor.confirm}</button>
				<button class="btn ghost small" type="button" onclick={() => undo(name)}>{t.pieceEditor.undo}</button>
			</span>
		{/snippet}
		{#each mainFields as field (field.name)}{@render input(field)}{/each}
		<details class="more wide" bind:open={moreOpen}>
			<summary><Icon name="chevron" size={14} />{t.calendar.add.more}{#if moreFilled}<span class="filled">{t.pieceEditor.filled(moreFilled)}</span>{/if}</summary>
			<div class="more-fields">
				{#each moreFields as field (field.name)}{@render input(field)}{/each}
				{#if hasContents}
					<!-- Medleys and suites: one song per line, each found by the search. -->
					<label class="field wide" id="medley-inhalt">
						{columns.contents}
						<textarea name="contents" maxlength="4000" rows={Math.min(12, Math.max(3, (current.contents ?? '').split('\n').length + 1))} placeholder={t.pieceEditor.contentsHint} bind:value={current.contents}></textarea>
						<span class="ui-hint">{t.pieceEditor.contentsLead}</span>
					</label>
				{/if}
				{#if hasFacts}
					<!-- Background for the Moderation and the Programmheft (#411), with a Wikipedia lookup. -->
					<div class="field wide" id="facts" class:suggested={!!marks.facts} oninput={() => delete marks.facts}>
						<FactsField
							name="facts"
							label={columns.facts}
							bind:value={current.facts}
							title={current.title ?? data.piece.title}
							composer={current.composerFull || current.composer}
							maxlength={maxLength('facts')}
							take={(value, source) => apply('facts', value, source)}
						>
							{#if marks.facts}{@render mark('facts')}{/if}
						</FactsField>
					</div>
				{/if}
				<label class="field wide">
					{columns.notes}
					<textarea name="notes" maxlength="1000" bind:value={current.notes}></textarea>
				</label>			</div>
		</details>
		{#if missingNames}<p class="ui-hint wide">{t.pieceEditor.missingColumns(missingNames)}</p>{/if}
		{#if markCount}<p class="ui-hint wide unchecked"><Icon name="sparkle" size={14} />{t.pieceEditor.unchecked(markCount)}</p>{/if}
		<div class="actions">
			{#if data.list}
				<button class="btn" name="liste" value={data.list.filter} disabled={saving.busy}><Icon name="check" size={16} />{t.details.saveNext}</button>
				<a class="btn ghost" href="/stuecke/angaben?filter={data.list.filter}">{t.details.backToList}</a>
			{:else}
				<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{t.pieceEditor.save}</button>
				<a class="btn ghost" href="/stuecke/{encodeURIComponent(data.piece.id)}">{t.pieceEditor.cancel}</a>
			{/if}
		</div>
		<!-- Several names, separated by commas: picking one adds it after those already typed. -->
		{#each fields as field (field.name)}
			{#if 'list' in field && data.state === 'ready'}
				<datalist id="{field.list}-list">
					{#each listCompletions(current[field.name] ?? '', data[field.list]) as option (option)}<option value={option}></option>{/each}
				</datalist>
			{/if}
		{/each}
	</form>

	<PieceSuggestions
		values={current}
		{apply}
		files={data.files}
		canRead={data.canRead}
		videoLength={data.videoLength}
		genres={data.genres}
		knownComposers={data.composers}
		naming={config.naming}
		category={data.piece.category}
		fromParts={data.fromParts}
	/>
	</div>
{/if}

<style>
	/* "Weitere Angaben" (#185): the fields most edits don't need, the same grid as above once open. */
	.more summary {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap);
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 600;
		list-style: none;
		cursor: pointer;
	}

	.more summary::-webkit-details-marker {
		display: none;
	}

	.more summary :global(svg) {
		transition: transform var(--fast) var(--ease);
	}

	.more[open] summary :global(svg) {
		transform: rotate(90deg);
	}

	.filled {
		font-weight: 400;
	}

	.filled::before {
		content: '·';
		margin-inline: var(--space-1);
	}

	.more-fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: var(--space-3);
		padding-top: var(--space-2);
	}


	h1 {
		margin-bottom: var(--space-2);
	}

	.lead {
		margin-bottom: var(--space-4);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.lead :global(svg) {
		margin-right: var(--space-1);
		vertical-align: -2px;
	}

	.msg {
		margin-bottom: var(--space-4);
	}

	form {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		background: var(--surface);
	}

	.wide,
	.actions {
		grid-column: 1 / -1;
	}

	.layout {
		display: grid;
		gap: var(--space-4);
		align-items: start;
	}

	@media (min-width: 1000px) {
		.layout {
			grid-template-columns: minmax(0, 1.4fr) minmax(320px, 1fr);
		}

		form {
			grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		}
	}

	.input {
		display: flex;
		gap: var(--space-2);
	}

	.input input,
	.input textarea {
		flex: 1;
		min-width: 0;
	}

	.input .btn {
		flex: none;
		align-self: center;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	/* A note under one field makes its row taller; the field beside it stays at the top. */
	.field {
		align-content: start;
	}

	/* A field a suggestion filled: outlined in the accent until confirmed, undone or typed over. */
	.suggested :global(input),
	.suggested :global(textarea) {
		border-color: var(--accent);
		box-shadow: 0 0 0 1px var(--accent);
	}

	.note {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 400;
	}

	.mark {
		color: var(--accent);
	}

	.unchecked {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin: 0;
		color: var(--accent);
	}
</style>
