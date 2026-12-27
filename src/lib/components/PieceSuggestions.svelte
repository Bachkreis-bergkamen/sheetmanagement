<script lang="ts">
	import { tick } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { readScoreText } from '#lib/music/score-text.ts';
	import { completeFromParts, writeVoices } from '#lib/music/score-instrumentation.ts';
	import type { ScoredVoice } from '#lib/music/instrumentation.ts';
	import type { TextRecognition } from '#lib/music/score-reader.ts';
	import { config } from '#lib/config/index.ts';
	import { composerAsUsual, searchWorks, suggestGenre, WikidataBusyError, type WorkCandidate } from '#lib/music/wikidata.ts';
	import { describeWork } from '#lib/music/work-lookup.ts';
	import { findRecordings, NoSearchesLeftError, recordingCell } from '#lib/find-recordings.ts';
	import { formatDuration } from '#lib/repertoire/duration.ts';
	import type { NamingRules } from '#lib/config/index.ts';
	import { videoLength as lengthOf } from '#lib/video-length.ts';
	import { parseRecordings } from '#lib/repertoire/recordings.ts';
	import { joinList, LIST_COLUMNS, listHas, splitList } from '#lib/repertoire/lists.ts';
	import Icon from './Icon.svelte';
	import ScoreViewer from './ScoreViewer.svelte';

	/**
	 * Suggestions for a piece's details: one button asks every source in turn (the text on the
	 * score, read in the browser; the parts' names; Wikidata; the Hörbeispiel's length) and lists
	 * what it found for the fields still empty, to tick before anything goes into the form. The
	 * rest stays offered below, and the score is open underneath to type from. What's taken over
	 * stays marked in the form until checked; nothing is saved until the form is.
	 */
	type Field = 'subtitle' | 'composer' | 'composerFull' | 'arranger' | 'catalogue' | 'genre' | 'recording' | 'duration' | 'instrumentation';
	let {
		values,
		apply,
		files,
		canRead,
		videoLength = false,
		genres,
		knownComposers,
		naming,
		category,
		fromParts = ''
	}: {
		/** The form's current values, to search with and to mark what's already filled in. */
		values: Record<string, string>;
		/** Into the form; the source is named next to the field until someone checks it. */
		apply: (field: Field, value: string, source: string) => void;
		/** PDFs to read from: the score first. */
		files: { id: string; label: string; score: boolean }[];
		/** Reading needs a signed-in member: the PDF comes through the app. */
		canRead: boolean;
		/** The deployment can ask YouTube for a video's length. */
		videoLength?: boolean;
		genres: string[];
		knownComposers: string[];
		naming: Pick<NamingRules, 'cataloguePatterns' | 'knownComposers'>;
		category?: string;
		/** The Besetzung the parts' names spell. */
		fromParts?: string;
	} = $props();

	interface Suggestion {
		field: Field;
		value: string;
		source: 'score' | 'both' | 'parts' | 'wikidata' | 'imslp' | 'archive' | 'youtube';
		/** False: listed, but not ticked by itself (the original's length). */
		sure?: boolean;
		/** A recording by its name; `value` is the link that goes into the form. */
		label?: string;
	}

	let suggestions = $state<Suggestion[]>([]);
	let busy = $state<'score' | 'ocr' | 'wikidata' | 'video' | null>(null);
	/** The file read last names its instruments only as a picture: text recognition can still read them (#249). */
	let scanned = $state(false);
	/** What the sources said: nothing found, a scan, offline. Several after "Automatisch ausfüllen". */
	let messages = $state<string[]>([]);
	const say = (text: string) => {
		if (!messages.includes(text)) messages = [...messages, text];
	};
	let candidates = $state<WorkCandidate[]>([]);
	let chosen = $state<string | null>(null);
	let wikidataUrl = $state<string | null>(null);
	// svelte-ignore state_referenced_locally
	let file = $state(files[0]?.id ?? '');
	// The pages themselves, open underneath, to type from what reading the text doesn't give.
	let viewing = $state(true);

	/** Adds suggestions, without repeating one already listed. */
	function add(list: Suggestion[]) {
		for (const item of list) {
			if (item.value && !suggestions.some((s) => s.field === item.field && s.value === item.value)) suggestions.push(item);
		}
	}

	// A genre the archive's own category already says, e.g. "Weihnachtsstücke" → Weihnachten.
	const fromArchive = $derived.by((): Suggestion[] => {
		const genre = suggestGenre({ category, title: values.title }, genres);
		return genre ? [{ field: 'genre', value: genre, source: 'archive' }] : [];
	});
	// The Besetzung the parts spell, for a piece whose score doesn't name its instruments.
	const fromPartsList = $derived<Suggestion[]>(fromParts ? [{ field: 'instrumentation', value: fromParts, source: 'parts' }] : []);
	const shown = $derived(
		[...suggestions, ...fromArchive, ...fromPartsList].filter((a, i, all) => all.findIndex((s) => s.field === a.field && s.value === a.value) === i)
	);

	/** The parts' own Besetzung is offered right at its field already, so it isn't listed again. */
	const listed = $derived(shown.filter((s) => !(s.field === 'instrumentation' && s.source === 'parts')));

	/**
	 * "Automatisch ausfüllen": every source in turn, each picking for the fields still empty before
	 * the next asks, so a composer read off the score narrows the search on Wikidata and a recording
	 * found there gives the length. The picks go into the form only once ticked: a found value is
	 * easily wrong (another work of the same name, the original's length), and a field that fills
	 * itself is easily missed. What's already in the form is never replaced.
	 */
	let auto = $state<string | null>(null);
	let filledCount = $state<number | null>(null);
	/** What "Automatisch ausfüllen" found, one per empty field, waiting to be ticked. */
	let picks = $state<Suggestion[] | null>(null);
	let ticked = $state<Field[]>([]);
	/** The form's value, or what was picked for it in this run. */
	const valueOf = (field: Field) => (values[field] ?? '').trim() || (picks?.find((s) => s.field === field)?.value ?? '');
	/** Which source wins a field when several suggest one. */
	const PREFER: Partial<Record<Field, Suggestion['source'][]>> = {
		// The recording's length is the orchestra's piece; Wikidata's is the original work's.
		duration: ['youtube', 'wikidata', 'imslp'],
		// The score names every instrument, the parts how many voices each has; alone, each may miss some.
		instrumentation: ['both', 'score', 'parts']
	};
	const rank = (s: Suggestion) => {
		const order = PREFER[s.field];
		const at = order ? order.indexOf(s.source) : 0;
		return at < 0 ? 99 : at;
	};
	function pickEmpty() {
		const list = [...(picks ?? [])];
		for (const field of new Set(shown.map((s) => s.field))) {
			if ((values[field] ?? '').trim() || list.some((s) => s.field === field)) continue;
			const best = shown.filter((s) => s.field === field).sort((a, b) => rank(a) - rank(b))[0];
			if (best) list.push(best);
		}
		picks = list;
	}
	async function autoFill() {
		messages = [];
		filledCount = null;
		picks = [];
		try {
			if (files.length && canRead) {
				auto = t.suggest.steps.score;
				await fromScore();
			}
			pickEmpty();
			if (values.title?.trim()) {
				auto = t.suggest.steps.wikidata;
				await lookUp();
				pickEmpty();
			}
			if (videoLength && values.title?.trim() && !valueOf('recording')) {
				auto = t.suggest.steps.recordings;
				await fromYoutube();
				pickEmpty();
			}
			// Only a single Hörbeispiel tells the piece's length: with several (movements, versions)
			// one video isn't the whole piece, and the editor offers their sum instead.
			const recordings = videoLength && !suggestions.some((s) => s.field === 'duration' && s.source === 'youtube') ? parseRecordings(valueOf('recording')) : [];
			const found = recordings.length === 1 ? recordings[0].youtube : undefined;
			if (found) {
				auto = t.suggest.steps.video;
				await fromVideo(found);
				pickEmpty();
			}
		} finally {
			auto = null;
			ticked = (picks ?? []).filter((s) => s.sure !== false).map((s) => s.field);
			if (!picks?.length) {
				picks = null;
				say(t.suggest.nothingNew);
			}
		}
	}
	/** Picks for fields still empty: one typed in meanwhile isn't overwritten. */
	const open = $derived((picks ?? []).filter((s) => !(values[s.field] ?? '').trim()));
	const taking = $derived(open.filter((s) => ticked.includes(s.field)));
	async function takePicks() {
		for (const s of taking) apply(s.field, s.value, t.suggest.sources[s.source]);
		filledCount = taking.length;
		picks = null;
		await tick();
	}

	/** The score's Besetzung, completed from the parts there are, and as the score alone has it. */
	function besetzungOf(voices: ScoredVoice[]): Suggestion[] {
		if (!voices.length) return [];
		return [
			{ field: 'instrumentation', value: writeVoices(completeFromParts(voices, fromParts, config)), source: fromParts ? 'both' : 'score' },
			{ field: 'instrumentation', value: writeVoices(voices), source: 'score' }
		];
	}

	async function fromScore() {
		busy = 'score';
		scanned = false;
		let recognition: TextRecognition | undefined;
		try {
			const { openScore, readScoreLines, readVoices, createTextRecognition } = await import('#lib/music/score-reader.ts');
			const score = await openScore(file);
			try {
				const lines = await readScoreLines(score);
				const found = readScoreText(lines, naming);
				const list: Suggestion[] = [];
				if (found.composer) {
					list.push({ field: 'composer', value: composerAsUsual(found.composer, knownComposers), source: 'score' });
					list.push({ field: 'composer', value: found.composer, source: 'score' });
					// The full name for the GEMA list (#146), when the score gives more than a surname.
					if (/\s/.test(found.composer.trim())) list.push({ field: 'composerFull', value: found.composer, source: 'score' });
				}
				if (found.arranger) list.push({ field: 'arranger', value: found.arranger, source: 'score' });
				if (found.catalogue) list.push({ field: 'catalogue', value: found.catalogue, source: 'score' });
				add(list);
				// The instruments the score is written for (#249). Most scores are scans: text recognition
				// goes along without being asked, unless the Besetzung is there already.
				const isScore = files.some((each) => each.id === file && each.score);
				const recognise = async () => {
					busy = 'ocr';
					if (auto) auto = t.suggest.steps.ocr;
					return (recognition ??= await createTextRecognition());
				};
				let voices: ScoredVoice[] = [];
				let recognised = false;
				try {
					({ voices, recognised } = await readVoices(score, config, isScore && !valueOf('instrumentation') ? recognise : undefined));
				} catch {
					say(t.suggest.ocrFailed);
				}
				add(besetzungOf(voices));
				scanned = isScore && !voices.length && !recognised;
				if (!list.length && !voices.length) {
					say(lines.length ? t.suggest.nothingInScore : t.suggest.scanOnly);
					viewing = true;
				}
			} finally {
				await score.destroy();
			}
		} catch (error) {
			say((error as { reason?: string }).reason === 'download' ? t.suggest.downloadFailed : t.suggest.unreadable);
		} finally {
			await recognition?.close();
			busy = null;
		}
	}

	/** The Besetzung of a scan on its own, by text recognition: for a piece that has one already. */
	async function fromScan() {
		busy = 'ocr';
		let recognition: TextRecognition | undefined;
		try {
			const { openScore, readVoices, createTextRecognition } = await import('#lib/music/score-reader.ts');
			const score = await openScore(file);
			try {
				const { voices } = await readVoices(score, config, async () => (recognition = await createTextRecognition()));
				if (voices.length) add(besetzungOf(voices));
				else say(t.suggest.nothingInScan);
			} finally {
				await score.destroy();
			}
		} catch {
			say(t.suggest.ocrFailed);
		} finally {
			await recognition?.close();
			busy = null;
		}
	}

	async function lookUp() {
		busy = 'wikidata';
		candidates = [];
		try {
			const title = values.title?.trim();
			if (!title) return;
			// One composer is enough to narrow the search.
			candidates = await searchWorks(title, splitList(valueOf('composer'))[0]);
			if (!candidates.length) say(t.suggest.nothingOnline);
			else await choose(candidates[0].id);
		} catch (error) {
			say(error instanceof WikidataBusyError ? t.suggest.busy : t.suggest.onlineFailed);
		} finally {
			busy = null;
		}
	}

	async function choose(id: string) {
		chosen = id;
		busy = 'wikidata';
		// Suggestions from another candidate go; the score's and the archive's stay.
		suggestions = suggestions.filter((s) => s.source !== 'wikidata' && s.source !== 'imslp');
		try {
			const { work, proposals } = await describeWork(id, {
				title: values.title,
				composer: valueOf('composer'),
				catalogue: valueOf('catalogue'),
				genre: values.genre,
				arranger: valueOf('arranger'),
				genres,
				knownComposers
			});
			wikidataUrl = work.url;
			add(proposals);
			if (!proposals.length) say(t.suggest.nothingInWork);
		} catch (error) {
			say(error instanceof WikidataBusyError ? t.suggest.busy : t.suggest.onlineFailed);
		} finally {
			busy = null;
		}
	}

	/** Recordings to listen to and choose from; the best one's length goes with it. */
	async function fromYoutube() {
		busy = 'video';
		try {
			const found = await findRecordings({ title: values.title, composer: valueOf('composer'), arranger: valueOf('arranger') });
			add(found.map((each) => ({ field: 'recording', value: recordingCell(each), label: `${each.title} · ${each.channel} · ${formatDuration(each.seconds)}`, source: 'youtube', sure: each.fits })));
			const [best] = found;
			if (best?.fits) add([{ field: 'duration', value: formatDuration(best.seconds), source: 'youtube', sure: best.lengthFits }]);
		} catch (error) {
			say(error instanceof NoSearchesLeftError ? t.suggest.youtubeSpent : t.suggest.videoFailed);
		} finally {
			busy = null;
		}
	}

	// The Hörbeispiel's length: a recording is rarely the orchestra's exact length, so a suggestion.
	async function fromVideo(id: string) {
		busy = 'video';
		try {
			const length = await lengthOf(id);
			if (length) add([{ field: 'duration', value: length, source: 'youtube' }]);
			else say(t.suggest.videoNoLength);
		} catch {
			say(t.suggest.videoFailed);
		} finally {
			busy = null;
		}
	}

	// With an arranger, the search looks for that arrangement only: the composer would bring up the original work.
	const youtube = $derived.by(() => {
		const arranger = values.arranger?.trim();
		const query = [values.title, arranger ? `arr. ${arranger}` : values.composer].map((part) => part?.trim()).filter(Boolean).join(' ');
		return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
	});
	const isList = (field: Field) => (LIST_COLUMNS as readonly string[]).includes(field);
	// In a list field a name counts as entered once it's one of the list's names.
	const filled = (s: Suggestion) =>
		isList(s.field) ? splitList(s.value).every((name) => listHas(values[s.field], name)) : (values[s.field] ?? '').trim() === s.value;
	/** "Ergänzen": the suggestion after the names already there. */
	const canAdd = (s: Suggestion) => isList(s.field) && !!splitList(values[s.field]).length;
	const added = (s: Suggestion) => joinList(splitList(`${values[s.field]}, ${s.value}`));
	const columns = t.sheet.pieces.columns;
</script>

<section class="suggest" aria-labelledby="suggest-title">
	<h2 id="suggest-title"><Icon name="sparkle" size={16} />{t.suggest.title}</h2>
	<p class="muted">{t.suggest.autoLead}</p>

	<div class="sources">
		<button class="btn secondary" type="button" onclick={autoFill} disabled={!!busy || !!auto}>
			<Icon name="sparkle" size={16} />{auto ? t.suggest.autoBusy(auto) : t.suggest.auto}
		</button>
		{#if scanned && canRead && file}
			<button class="btn ghost small" type="button" onclick={() => ((messages = []), fromScan())} disabled={!!busy || !!auto} title={t.suggest.ocrHint}>
				<Icon name="text" size={16} />{busy === 'ocr' ? t.suggest.ocrReading : t.suggest.ocr}
			</button>
		{/if}
		<a class="btn ghost small" href={youtube} target="_blank" rel="noopener noreferrer" title={t.suggest.youtubeHint}>
			<Icon name="headphones" size={16} />{t.suggest.youtube}
		</a>
	</div>

	{#if picks && !auto}
		<!-- What was found, ticked by default: a wrong one is unticked before it reaches the form. -->
		<fieldset class="picks">
			<legend>{t.suggest.picksTitle}</legend>
			<p class="hint">{t.suggest.picksLead}</p>
			{#each open as pick (pick.field)}
				<label>
					<input type="checkbox" bind:group={ticked} value={pick.field} />
					<span class="field">{columns[pick.field]}</span>
					<span class="value">{pick.label ?? pick.value}</span>
					<span class="from">{t.suggest.sources[pick.source]}</span>
				</label>
			{/each}
			<div class="sources">
				<button class="btn secondary small" type="button" onclick={takePicks} disabled={!taking.length}>
					<Icon name="check" size={16} />{t.suggest.takePicks(taking.length)}
				</button>
				<button class="btn ghost small" type="button" onclick={() => (picks = null)}>{t.suggest.discardPicks}</button>
			</div>
		</fieldset>
	{/if}
	{#if filledCount !== null}<p class="msg ok" role="status">{t.suggest.autoDone(filledCount)}</p>{/if}
	{#each messages as text (text)}<p class="msg info" role="status">{text}</p>{/each}

	{#if candidates.length > 1}
		<fieldset class="candidates">
			<legend>{t.suggest.whichWork}</legend>
			{#each candidates as candidate (candidate.id)}
				<label>
					<input type="radio" name="wikidata-work" checked={chosen === candidate.id} onchange={() => choose(candidate.id)} disabled={!!busy} />
					<span><strong>{candidate.label}</strong>{#if candidate.description}<span class="muted">{' · '}{candidate.description}</span>{/if}</span>
				</label>
			{/each}
		</fieldset>
	{/if}

	{#if listed.length}
		<ul class="list">
			{#each listed as suggestion (suggestion.field + suggestion.value)}
				<li>
					<span class="field">{columns[suggestion.field]}</span>
					<span class="value">
						{#if suggestion.label}<a href={parseRecordings(suggestion.value)[0]?.url} target="_blank" rel="noopener noreferrer">{suggestion.label}</a>{:else}{suggestion.value}{/if}
					</span>
					<span class="from">{t.suggest.sources[suggestion.source]}</span>
					{#if filled(suggestion)}
						<span class="done"><Icon name="check" size={14} />{t.suggest.applied}</span>
					{:else}
						<span class="takes">
							{#if canAdd(suggestion)}
								<button class="take" type="button" onclick={() => apply(suggestion.field, added(suggestion), t.suggest.sources[suggestion.source])}>{t.suggest.add}</button>
							{/if}
							<button class="take" type="button" onclick={() => apply(suggestion.field, suggestion.value, t.suggest.sources[suggestion.source])}>{t.suggest.apply}</button>
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if wikidataUrl}
		<a class="source-link" href={wikidataUrl} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />{t.suggest.openWikidata}</a>
	{/if}

	<!-- The score underneath, open from the start: what reading doesn't find is typed off the page. -->
	{#if files.length && canRead}
		<div class="pages">
			{#if files.length > 1}
				<select bind:value={file} aria-label={t.suggest.fileLabel}>
					{#each files as option (option.id)}<option value={option.id}>{option.label}</option>{/each}
				</select>
			{/if}
			<button class="btn ghost small" type="button" onclick={() => (viewing = !viewing)} aria-pressed={viewing}>
				<Icon name="eye" size={16} />{viewing ? t.viewer.hide : t.viewer.show}
			</button>
		</div>
		{#if viewing && file}<ScoreViewer fileId={file} />{/if}
	{/if}
</section>

<style>
	.suggest {
		min-width: 0;
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		background: var(--surface);
	}

	h2 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-size: var(--text-base);
	}

	.muted,
	.hint {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.hint {
		font-size: var(--text-xs);
	}

	.sources,
	.pages {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.pages {
		margin-top: var(--space-2);
		padding-top: var(--space-3);
		border-top: 1px solid var(--hairline);
	}

	.pages select {
		max-width: 220px;
		height: 32px;
		padding: 0 var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: max(var(--control-min), var(--text-xs));
	}

	/* A fieldset is as wide as its longest line unless told otherwise; long descriptions should wrap. */
	.candidates {
		min-inline-size: 0;
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-control);
		font-size: var(--text-sm);
	}

	.candidates legend {
		padding: 0 var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.candidates label {
		display: flex;
		gap: var(--space-2);
		align-items: baseline;
		cursor: pointer;
	}

	.candidates input,
	.picks input {
		accent-color: var(--accent);
	}

	/* What "Automatisch ausfüllen" found, ticked to take over: the same rows as the list below. */
	.picks {
		min-inline-size: 0;
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: var(--space-2) var(--space-3) var(--space-3);
		border: 1px solid var(--accent);
		border-radius: var(--radius-control);
		font-size: var(--text-sm);
	}

	.picks legend {
		padding: 0 var(--space-1);
		font-weight: 600;
	}

	.picks label {
		display: grid;
		grid-template-columns: auto 7.5em 1fr;
		align-items: center;
		gap: 2px var(--space-2);
		min-height: var(--tap);
		cursor: pointer;
	}

	/* The source under the value, as in the list below: a long line-up needs the width. */
	.picks .from {
		grid-column: 3;
		justify-self: start;
	}

	.picks .sources {
		margin-top: var(--space-1);
	}

	.list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.list li {
		display: grid;
		grid-template-columns: 7.5em 1fr auto;
		align-items: center;
		gap: 2px var(--space-3);
		padding: var(--space-2) 0;
		font-size: var(--text-sm);
	}

	/* The source goes under the value: beside it, a long line-up had room for one word a line. */
	.list .from {
		grid-column: 2;
		justify-self: start;
	}

	.list .takes,
	.list .done {
		grid-area: 1 / 3 / span 2;
	}

	.list li + li {
		border-top: 1px solid var(--border);
	}

	.field {
		color: var(--text-muted);
		font-weight: 600;
	}

	.value {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.from {
		padding: 0 6px;
		border-radius: var(--radius-xs);
		background: var(--surface-2);
		color: var(--text-muted);
		font-size: var(--text-2xs);
	}

	.take {
		height: 28px;
		padding: 0 var(--space-3);
		border: 1px solid var(--accent);
		border-radius: var(--radius-pill);
		background: none;
		color: var(--accent);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 600;
		cursor: pointer;
	}

	.takes {
		display: flex;
		gap: var(--space-1);
	}

	.done {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		color: var(--ok);
		font-size: var(--text-xs);
	}

	.source-link {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		justify-self: start;
		color: var(--accent);
		font-size: var(--text-xs);
	}

	@media (max-width: 520px) {
		.list li {
			grid-template-columns: 1fr auto;
		}

		.field {
			grid-column: 1 / -1;
		}

		.list .from {
			display: none;
		}

		.list .takes,
		.list .done {
			grid-area: 2 / 2;
		}

		.picks label {
			grid-template-columns: auto 1fr;
		}

		.picks .value,
		.picks .from {
			grid-column: 2;
		}
	}
</style>
