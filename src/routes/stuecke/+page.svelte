<script lang="ts">
	import { listHas } from '#lib/repertoire/lists.ts';
	import { composerLine } from '#lib/repertoire/contents.ts';
	import { onMount } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import * as t from '#lib/i18n/texts.ts';
	import { searchText } from '#lib/music/text.ts';
	import { findPiece, type FoundBy } from '#lib/music/piece-search.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import FilterPanel from '#lib/components/FilterPanel.svelte';
	import { applyFilters, known, type FilterGroup, type FilterOption } from '#lib/filters.ts';
	import Icon from '#lib/components/Icon.svelte';
	import Nothing from '#lib/components/Nothing.svelte';
	import RandomButton from '#lib/components/RandomButton.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import VoicesThere from '#lib/components/VoicesThere.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { dateFormat } from '#lib/events/format.ts';
	import { readLocal, readLocalJson, writeLocal } from '#lib/local-storage.ts';
	import { newSince, newsPeriod } from '#lib/music/recent.ts';
	import { newsLine } from '#lib/music/news-line.ts';

	let { data } = $props();

	type Piece = (typeof data.pieces)[number];
	const NEEDS_WORK = 'zustand:luecken';
	const NEW_PIECES = 'neu:stuecke';
	const NEW_PARTS = 'neu:stimmen';
	const NEW_FOR_ME = 'ich:neu';
	/** The last visit to the archive, in this browser: what's new since then gets a mark. */
	const LAST_VISIT = 'archiv:letzter-besuch';
	/** This visit's start and when the list was last open, shared by the tabs (#434). */
	const VISIT = 'archiv:besuch';
	// "/stuecke?suche=Bariton", from the quick search's "Alle im Archiv" or a shared link.
	// svelte-ignore state_referenced_locally
	let query = $state(page.url.searchParams.get('suche') ?? '');
	/** Several at once: any within a group, all across groups (#lib/filters.ts). */
	// "/stuecke?neu", from the start page's "Neu im Archiv": what arrived lately, newest first.
	// svelte-ignore state_referenced_locally
	let chosen = $state<string[]>(page.url.searchParams.has('neu') ? [NEW_PIECES, NEW_PARTS] : []);
	let input: HTMLInputElement | undefined = $state();

	// Keep search and filters when coming back from a piece.
	export const snapshot = {
		capture: () => ({ query, chosen }),
		restore: (value: { query: string; chosen?: string[] }) => ((query = value.query), (chosen = value.chosen ?? []))
	};

	const option = (value: string, label: string, test: (piece: Piece) => boolean) => ({ value, label, test });
	/** Only options some piece has: an empty "Mir zugeteilt" would just be noise. */
	const some = (options: FilterOption<Piece>[]) => options.filter((each) => data.pieces.some(each.test));
	const filterGroups = $derived(
		[
			{
				key: 'news',
				label: t.pieces.filterGroups.news,
				options: some([
					option(NEW_PIECES, t.pieces.newPieces, (piece) => !!piece.news?.newPiece),
					option(NEW_PARTS, t.pieces.newParts, (piece) => !!piece.news && !piece.news.newPiece)
				])
			},
			{
				key: 'mine',
				label: t.pieces.filterGroups.mine,
				options: some([
					option('ich:stimme', t.pieces.myPart, (piece) => piece.mine),
					option('ich:zugeteilt', t.pieces.assigned, (piece) => piece.assigned),
					option('ich:konzerte', t.pieces.coming, (piece) => piece.coming),
					option(NEW_FOR_ME, t.pieces.newForMe, (piece) => !!piece.news?.parts.some((part) => part.mine))
				])
			},
			{
				key: 'programs',
				label: t.pieces.filterGroups.programs,
				options: data.programs.map((program) => option(`programm:${program}`, program, (piece) => piece.programs.includes(program)))
			},
			{
				key: 'categories',
				label: t.pieces.filterGroups.categories,
				options: data.categories.map((genre) => option(`kategorie:${genre}`, genre, (piece) => piece.genres.includes(genre)))
			},
			{
				key: 'difficulty',
				label: t.pieces.filterGroups.difficulty,
				options: data.difficulties.map((value) => option(`schwierigkeit:${value}`, value, (piece) => piece.difficulty === value))
			},
			{
				key: 'length',
				label: t.pieces.filterGroups.length,
				options: some(
					(['kurz', 'mittel', 'lang'] as const).map((length) => option(`dauer:${length}`, t.pieces.lengths[length], (piece) => piece.length === length))
				)
			},
			{
				key: 'state',
				label: t.pieces.filterGroups.state,
				options: some([
					option(NEEDS_WORK, t.pieces.needsWork, (piece) => (piece.status !== 'ok' && piece.status !== 'none') || !!piece.noScore),
					option('zustand:ohne', t.pieces.noMusic, (piece) => piece.status === 'none'),
					option('zustand:hoerbeispiel', t.pieces.withRecording, (piece) => piece.recording)
				])
			}
		].filter((group) => group.options.length) satisfies FilterGroup<Piece>[]
	);

	// "/stuecke?komponist=Bach", linked from a piece page: all works by one composer.
	const composer = $derived(page.url.searchParams.get('komponist')?.trim() || null);
	/** The loose files of a category's Drive folder, when exactly that genre is chosen. */
	const activeCategory = $derived.by(() => {
		const categories = chosen.filter((value) => value.startsWith('kategorie:'));
		const folders = categories.length === 1 ? (data.categoryFolders[categories[0].slice('kategorie:'.length)] ?? []) : [];
		return folders.find((folder) => data.categoryFiles[folder]?.length) ?? null;
	});

	// First the search (and the composer), then the filters: their counts count what the search left.
	const searched = $derived.by(() => {
		const words = searchText(query).split(/\s+/).filter(Boolean);
		const found = new Map<string, FoundBy>();
		const result = data.pieces.filter((piece) => {
			// Also the works this composer wrote with others ("Mozart, Haydn").
			if (composer && !listHas(piece.composer, composer)) return false;
			const by = findPiece(piece, words);
			if (by && (by.instruments.length || by.song || by.note)) found.set(piece.id, by);
			return !!by;
		});
		return { result, found };
	});
	/** Asking for a scan of a piece the archive lacks, with what was searched for as its title. */
	const wishHref = $derived(query.trim() ? `/scan-wunsch?titel=${encodeURIComponent(query.trim())}` : '/scan-wunsch');
	/** A new piece, with what was searched for as its title. */
	const newHref = $derived(query.trim() && !searched.result.length ? `/stuecke/neu?titel=${encodeURIComponent(query.trim())}` : '/stuecke/neu');
	const visible = $derived(applyFilters(searched.result, filterGroups, chosen));
	// Why a piece was found, when only by a part or a note ("Bariton", "Goldfinger").
	const foundBy = $derived(searched.found);

	/** Letters NFD doesn't take apart, by the one the collator sorts them with (#431). */
	const BASE_LETTERS: Record<string, string> = { Ø: 'O', Œ: 'O', Æ: 'A', Ł: 'L', Đ: 'D', Ð: 'D', Þ: 'T' };
	const letterOf = (title: string) => {
		const char = title.charAt(0).toUpperCase();
		const first = BASE_LETTERS[char] ?? searchText(char).toUpperCase();
		return /^[A-Z]$/.test(first) ? first : '#';
	};

	/**
	 * With a "Neu" filter on, the newest first, by week; else A to Z. Only options that are
	 * there count: "/stuecke?neu" when nothing is new, or an old snapshot, filters nothing (#427).
	 */
	const newestFirst = $derived(known(filterGroups, chosen).some((value) => value.startsWith('neu:') || value === NEW_FOR_ME));

	const groups = $derived.by(() => {
		const result: { key: string; heading: string; pieces: typeof visible }[] = [];
		const ordered = newestFirst ? [...visible].sort((a, b) => (b.news?.at ?? '').localeCompare(a.news?.at ?? '')) : visible;
		for (const piece of ordered) {
			// Pieces with nothing new (let in by another option of the same group) come last, A to Z.
			const key = newestFirst ? newsPeriod(piece.news, data.now) : letterOf(piece.title);
			// One group per key, even if the collator puts a title elsewhere: the list is keyed by it.
			let group = result.find((each) => each.key === key);
			if (!group) result.push((group = { key, heading: newestFirst ? t.pieces.periods[key as keyof typeof t.pieces.periods] : key, pieces: [] }));
			group.pieces.push(piece);
		}
		return result;
	});

	/** Since when things are new for this visitor; known only in the browser. */
	let since = $state<number | null>(null);
	const isNew = (piece: Piece) => since !== null && !!piece.news && Date.parse(piece.news.at) > since;
	const unseen = $derived(since === null ? 0 : data.pieces.filter(isNew).length);

	const addedDay = (at: string) => dateFormat(config.locale, { day: 'numeric', month: 'short', timeZone: config.timeZone }).format(new Date(at));

	function readSession(key: string): string | null {
		try {
			return sessionStorage.getItem(key);
		} catch {
			return null;
		}
	}

	// The address follows the search, so it can be shared and survives a reload; no new history entry.
	let mounted = $state(false);
	$effect(() => {
		const wanted = query.trim();
		if (!mounted || wanted === (page.url.searchParams.get('suche') ?? '')) return;
		const url = new URL(page.url.href);
		if (wanted) url.searchParams.set('suche', wanted);
		else url.searchParams.delete('suche');
		const timer = setTimeout(() => replaceState(url, page.state), 300);
		return () => clearTimeout(timer);
	});

	onMount(() => {
		mounted = true;
		const stored = readLocalJson(VISIT);
		const visit = stored && typeof stored === 'object' ? (stored as { since?: unknown; at?: unknown }) : null;
		const kept = newSince({ lastVisit: readLocal(LAST_VISIT), session: readSession(LAST_VISIT), visit }, Date.now(), data.asOf ?? undefined);
		since = kept.since;
		writeLocal(LAST_VISIT, kept.lastVisit);
		writeLocal(VISIT, JSON.stringify(kept.visit));
		try {
			sessionStorage.setItem(LAST_VISIT, kept.session);
		} catch {
			// Without session storage the marks go with the next visit to the list.
		}
		// "/" jumps to the search field, like on many sites.
		const onKey = (event: KeyboardEvent) => {
			if (event.key === '/' && document.activeElement?.tagName !== 'INPUT') {
				event.preventDefault();
				input?.focus();
			}
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});
</script>

<Title title={t.pieces.title} />
<PageHeader title={t.pieces.title} lead={t.pieces.lead} />

{#if data.error === 'not-configured'}
	<EmptyState icon="music" text={t.pieces.empty} />
{:else if data.error === 'loading'}
	<div class="notice">
		<p>{t.pieces.loading}</p>
	</div>
{:else if data.error}
	<div class="notice">
		<p>{t.pieces.failed}</p>
		<a href="/einstellungen/status">{t.pieces.checkStatus}</a>
	</div>
{:else}
	<div class="tools">
		<div class="bar">
			<label class="search" data-tour="pieces">
				<Icon name="search" size={18} />
				<input
					bind:this={input}
					bind:value={query}
					type="search"
					placeholder={t.pieces.search}
					aria-label={t.pieces.searchLabel}
					autocomplete="off"
					spellcheck="false"
				/>
				{#if query}
					<button class="clear" onclick={() => (query = '')} aria-label={t.pieces.clearSearch}>
						<Icon name="x" size={16} />
					</button>
				{/if}
			</label>

			<FilterPanel bind:value={chosen} items={searched.result} groups={filterGroups} label={t.pieces.filter} size="large" />
		</div>

		{#if composer}
			<a class="composer" href="/stuecke" aria-label={t.pieces.clearComposer} title={t.pieces.clearComposer}>
				{t.pieces.byComposer(composer)}
				<Icon name="x" size={14} />
			</a>
		{/if}

	</div>

	{#if activeCategory && data.categoryFiles[activeCategory]?.length}
		<div class="category-files">
			<span class="label">{t.pieces.categoryFiles}</span>
			{#each data.categoryFiles[activeCategory] as file (file.id)}
				<a href={file.url} target="_blank" rel="noopener noreferrer"><Icon name="file" size={16} />{file.name}</a>
			{/each}
		</div>
	{/if}

	{#if unseen && !newestFirst}
		<p class="news-hint">
			<span class="new-mark">{t.pieces.newMark}</span>
			<span>{t.pieces.newSinceVisit(unseen)}</span>
			<button class="link" onclick={() => (chosen = [...chosen.filter((value) => !value.startsWith('neu:')), NEW_PIECES, NEW_PARTS])}>{t.pieces.showNew} →</button>
		</p>
	{/if}

	<div class="under">
		<p class="count" aria-live="polite">
			{t.pieces.count(visible.length)}
			{#if chosen.includes(NEEDS_WORK)}· <a class="gaps-link" href="/fehlende-stimmen">{t.gaps.link} →</a>{/if}
			{#if data.canWish && visible.length}· {t.scanWish.pieceMissing} <a class="gaps-link" href={wishHref}>{t.scanWish.button}</a>{/if}
		</p>
		{#if data.canAdd}<a class="btn ghost" href={newHref}><Icon name="plus" size={16} />{t.newPiece.title}</a>{/if}
		<RandomButton />
	</div>

	{#if visible.length === 0}
		<Nothing text={t.pieces.noResults} glyphs={['violin', 'clarinet', 'trumpet']}>
			{#if query || chosen.length}<button class="btn secondary" onclick={() => ((query = ''), (chosen = []))}>{t.pieces.clearSearch}</button>{/if}
			{#if data.canAdd}<a class="btn" href={newHref}><Icon name="plus" size={16} />{t.newPiece.title}</a>{/if}
			{#if data.canWish}<a class="btn" class:secondary={data.canAdd} href={wishHref}>{t.scanWish.button}</a>{/if}
		</Nothing>
	{:else}
		{#each groups as group (group.key)}
			<section class="group">
				<h2 class="letter" class:period={newestFirst}>{group.heading}</h2>
				<ul class="ui-list">
					{#each group.pieces as piece (piece.id)}
						<li>
							<a class="row" href="/stuecke/{piece.id}">
								<span class="main">
									<span class="title">
										{piece.title}
										{#if piece.recording}<span class="listen" title={t.piece.recording}><Icon name="headphones" size={14} /></span>{/if}
										{#if isNew(piece)}<span class="new-mark" title={t.pieces.newMarkLabel}>{t.pieces.newMark}</span>{/if}
									</span>
									{#if piece.subtitle}<span class="subtitle">{piece.subtitle}</span>{/if}
									{#if newestFirst && piece.news}
										<span class="news">{newsLine(piece.news)} · {addedDay(piece.news.at)}</span>
									{/if}
									{#if piece.composer || piece.catalogue || piece.category || piece.programs.length}
										<span class="meta">
											<!-- A medley names two composers "und mehr"; its songs are in "Inhalt". -->
											{[composerLine(piece.composer), piece.catalogue].filter(Boolean).join(' · ')}
											{#each piece.programs as program (program)}<span class="tag program">{program}</span>{/each}
											{#if piece.category}<span class="tag">{piece.category}</span>{/if}
										</span>
									{/if}
									{#if foundBy.get(piece.id)}
										{@const by = foundBy.get(piece.id)!}
										<span class="found">
											{#if by.instruments.length}<span>{t.pieces.foundParts(by.instruments.join(', '))}</span>{/if}
											{#if by.song}<span class="note">{t.pieces.foundSong(by.song)}</span>{/if}
											{#if by.note}<span class="note">{t.pieces.foundNote(by.note)}</span>{/if}
										</span>
									{/if}
								</span>
								<span class="side">
									{#if piece.voices || piece.status !== 'ok' || piece.noScore}
										<span class="marks">
											{#if piece.voices}
												<VoicesThere voices={piece.voices} />
											{:else if piece.status !== 'ok'}
												<span class="status {piece.status}">{t.pieces.status[piece.status]}</span>
											{/if}
											{#if piece.noScore}<span class="status missing">{t.pieces.noScore}</span>{/if}
										</span>
									{/if}
									{#if piece.status !== 'none'}<span class="parts">{t.pieces.parts(piece.partCount)}</span>{/if}
									<span class="chevron"><Icon name="chevron" size={16} /></span>
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	{/if}
{/if}

<style>
	.listen {
		display: inline-flex;
		vertical-align: -2px;
		margin-left: var(--space-1);
		color: var(--accent);
	}

	.new-mark {
		display: inline-block;
		margin-left: var(--space-1);
		padding: 0 var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--accent);
		color: var(--accent-contrast);
		font-size: var(--text-2xs);
		font-weight: 700;
		vertical-align: 1px;
	}

	.news-hint {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin: var(--space-3) 0 0;
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-l);
		background: var(--accent-soft);
		font-size: var(--text-md);
	}

	.news-hint .new-mark {
		margin-left: 0;
	}

	.news-hint .link {
		min-height: 44px;
		margin-left: auto;
		padding: 0 var(--space-2);
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.news {
		color: var(--accent);
		font-size: var(--text-sm);
	}

	.letter.period {
		font-size: var(--text-md);
	}

	.gaps-link {
		color: var(--accent);
		font-weight: 600;
	}

	.tools {
		position: sticky;
		top: var(--header-height);
		z-index: 5;
		display: grid;
		/* No wider than the page, also with large text on a small phone. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		margin: 0 calc(-1 * var(--space-4));
		padding: var(--space-3) var(--space-4);
		background: color-mix(in oklab, var(--bg) 85%, transparent);
		backdrop-filter: saturate(1.6) blur(20px);
		-webkit-backdrop-filter: saturate(1.6) blur(20px);
		border-bottom: 1px solid transparent;
	}

	.search {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		height: 46px;
		padding: 0 var(--space-2) 0 var(--space-4);
		border: 1px solid transparent;
		border-radius: var(--radius-m);
		background: var(--surface-2);
		color: var(--text-muted);
		transition:
			border-color var(--fast) var(--ease),
			background var(--fast) var(--ease),
			box-shadow var(--fast) var(--ease);
	}

	.search:focus-within {
		border-color: var(--accent);
		background: var(--surface);
		box-shadow: 0 0 0 4px var(--accent-soft);
	}

	.search input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		outline: 0;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--text-base);
	}

	.search input::-webkit-search-cancel-button {
		display: none;
	}

	.clear {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		color: var(--text-muted);
		cursor: pointer;
	}

	.bar {
		display: flex;
		gap: var(--space-2);
	}

	.bar .search {
		flex: 1;
		min-width: 0;
	}

	.composer {
		display: inline-flex;
		align-items: center;
		justify-self: start;
		gap: var(--space-2);
		padding: 6px 12px 6px 14px;
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.composer:hover {
		background: color-mix(in oklab, var(--accent) 22%, transparent);
	}

	.category-files {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		margin-top: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		font-size: var(--text-md);
	}

	.category-files .label {
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.category-files a {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--accent);
		font-weight: 600;
	}

	.under {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin: var(--space-3) 0 var(--space-2);
	}

	.count {
		flex: 1 1 12rem;
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.group {
		margin-top: var(--space-5);
	}

	.letter {
		margin: 0 0 var(--space-2) var(--space-1);
		color: var(--accent);
		font-family: var(--font-display);
		font-size: var(--text-lg);
	}

	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 60px;
		padding: var(--space-3) var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	.row:hover {
		background: var(--surface-2);
	}

	.main {
		display: grid;
		gap: 2px;
		min-width: 0;
		flex: 1;
	}

	.title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.subtitle {
		font-size: var(--text-md);
		overflow-wrap: anywhere;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.found {
		display: grid;
		gap: 2px;
		color: var(--accent);
		font-size: var(--text-sm);
	}

	.found .note {
		color: var(--text-muted);
		font-style: italic;
	}

	.tag {
		padding: 0 var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 600;
		white-space: nowrap;
	}

	/* Pieces in a current programme stand out, softly. */
	.tag.program {
		background: var(--accent-soft);
		color: var(--accent);
	}

	.side {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		flex: none;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.marks {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.status {
		padding: 1px var(--space-2);
		white-space: nowrap;
		border-radius: var(--radius-pill);
		font-size: var(--text-2xs);
		font-weight: 600;
		color: var(--warn);
		background: color-mix(in oklab, var(--warn) 14%, transparent);
	}

	.status.none {
		color: var(--text-muted);
		background: var(--surface-2);
	}

	.status.missing {
		color: var(--danger);
		background: color-mix(in oklab, var(--danger) 12%, transparent);
	}

	.chevron {
		display: grid;
		transition: transform 0.15s;
	}

	.row:hover .chevron {
		transform: translateX(2px);
		color: var(--accent);
	}

	.notice {
		padding: var(--space-6) var(--space-4);
		text-align: center;
		color: var(--text-muted);
	}

	.notice {
		display: grid;
		gap: var(--space-3);
		justify-items: center;
	}

	.notice a {
		color: var(--accent);
		font-weight: 600;
	}

	@media (max-width: 560px) {
		.parts {
			display: none;
		}

		.side {
			gap: var(--space-2);
		}

		/* One above the other, so the title keeps its room. */
		.marks {
			flex-direction: column;
			align-items: flex-end;
			gap: var(--space-1);
		}
	}
</style>
