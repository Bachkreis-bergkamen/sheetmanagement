<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { FormState } from '#lib/forms.svelte.ts';
	import { guardUnsaved } from '#lib/unsaved.svelte.ts';
	import { flip } from 'svelte/animate';
	import * as t from '#lib/i18n/texts.ts';
	import { pickedIn, withPicked, type SectionChoice } from '#lib/music/section-picks.ts';
	import { searchText } from '#lib/music/text.ts';
	import { joinList, splitList } from '#lib/repertoire/lists.ts';
	import { formatDuration, parseDuration, programLength, roundMinutes } from '#lib/repertoire/duration.ts';
	import { similarPieces } from '#lib/repertoire/archive-edit.ts';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import ComposerUsual from '#lib/components/ComposerUsual.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import SaveBar from '#lib/components/SaveBar.svelte';
	import Title from '#lib/components/Title.svelte';

	let { data, form } = $props();

	/** Pieces kept in subfolders (a folder per movement, or "Ouvertüre", "Finale"), by their name: what a programme can pick from (#361). */
	const movements = $derived(new Map(data.state === 'ready' ? data.pieces.flatMap((piece) => (piece.movements ? [[piece.name, piece.movements] as const] : [])) : []));

	/**
	 * Picks movements or other parts in an entry's note, where "Meine Noten" reads them: from the
	 * whole piece, a tap means only that one, then each tap adds or drops one; none left (or all)
	 * is the whole piece again.
	 */
	function toggleSection(entry: Entry, all: SectionChoice[], choice: SectionChoice) {
		const named = pickedIn(entry.notes, all);
		const next = named.includes(choice) ? named.filter((other) => other !== choice) : [...named, choice];
		entry.notes = withPicked(entry.notes, next.length === all.length ? [] : next, all);
	}

	interface Entry {
		key: number;
		piece: string;
		title: string;
		subtitle?: string;
		notes: string;
		/** Who plays it, the lead first ("A, EO"); empty when only one orchestra plays the concert. */
		orchestra: string;
		duration?: number;
		/** A guest piece's own details, kept on its programme row. */
		composer?: string;
		arranger?: string;
		publisher?: string;
		durationText?: string;
	}

	// Who plays the concert, to pick per piece (#502); none when only one does.
	const performers = $derived(data.state === 'ready' ? data.performers : []);
	const rank = (short: string) => {
		const index = performers.findIndex((performer) => performer.short === short);
		return index === -1 ? performers.length : index;
	};
	const nameOf = (short: string) => performers.find((performer) => performer.short === short)?.name ?? short;
	const leadOf = (entry: Pick<Entry, 'orchestra'>) => splitList(entry.orchestra)[0] ?? '';
	const alongOf = (entry: Pick<Entry, 'orchestra'>) => splitList(entry.orchestra).slice(1);
	const performing = (lead: string, along: string[]) => joinList([lead, ...along.filter((short) => short !== lead).sort((a, b) => rank(a) - rank(b))]);

	/** Sorted by lead orchestra, in the concert's order; within each, as they are played. */
	function regroup() {
		const sorted = entries.map((entry, i) => ({ entry, i })).sort((a, b) => rank(leadOf(a.entry)) - rank(leadOf(b.entry)) || a.i - b.i);
		entries = sorted.map(({ entry }) => entry);
	}

	/** Another lead: the piece moves to the end of that orchestra's pieces; the old lead stops playing it. */
	function setLead(entry: Entry, lead: string) {
		entry.orchestra = performing(lead, alongOf(entry));
		entries = [...entries.filter((other) => other !== entry), entry];
		regroup();
	}

	function toggleAlong(entry: Entry, short: string) {
		const along = alongOf(entry);
		entry.orchestra = performing(leadOf(entry), along.includes(short) ? along.filter((other) => other !== short) : [...along, short]);
	}

	let nextKey = 0;
	// The editor's working copy; the page data is only the starting point.
	// svelte-ignore state_referenced_locally
	let entries = $state<Entry[]>(data.state === 'ready' ? data.entries.map((entry) => ({ ...entry, key: nextKey++ })) : []);
	regroup();

	/** The lead groups shown, each with its pieces. */
	const groups = $derived.by(() => {
		const result: { lead: string; entries: Entry[] }[] = [];
		for (const entry of entries) {
			const lead = leadOf(entry);
			if (result.at(-1)?.lead !== lead) result.push({ lead, entries: [] });
			result.at(-1)!.entries.push(entry);
		}
		return result;
	});

	/** Who plays a piece added now: as asked for ("?orchester="), else all of ours. */
	// svelte-ignore state_referenced_locally
	const newOrchestra = data.state === 'ready' ? data.defaultOrchestra : '';
	let query = $state('');
	const saving = new FormState();
	const sharing = new FormState();
	let dragged = $state<number | null>(null);

	const matches = $derived.by(() => {
		if (data.state !== 'ready') return [];
		const words = searchText(query).split(/\s+/).filter(Boolean);
		if (!words.length) return [];
		return data.pieces.filter((piece) => words.every((word) => piece.search.includes(word))).slice(0, 8);
	});

	function add(piece: { name: string; title: string; subtitle?: string; duration?: number }) {
		entries.push({ key: nextKey++, piece: piece.name, title: piece.title, subtitle: piece.subtitle, duration: piece.duration, notes: '', orchestra: newOrchestra });
		regroup();
		query = '';
	}

	// The programme's length while it's put together (#117).
	const length = $derived(programLength(entries.map((entry) => entry.duration)));

	/** Within the same lead orchestra's pieces only. */
	function move(from: number, to: number) {
		if (to < 0 || to >= entries.length || from === to || leadOf(entries[from]) !== leadOf(entries[to])) return;
		const [entry] = entries.splice(from, 1);
		entries.splice(to, 0, entry);
	}

	const payload = $derived(
		JSON.stringify(
			entries.map(({ piece, notes, orchestra, composer, arranger, publisher, durationText }) => ({
				piece,
				notes,
				...(orchestra ? { orchestra } : {}),
				composer,
				arranger,
				publisher,
				duration: durationText
			}))
		)
	);

	// A piece the guests bring: not in our archive, typed in with what the GEMA list needs.
	let guestPiece = $state<{ title: string; composer: string; arranger: string; publisher: string; duration: string } | null>(null);
	function addGuestPiece() {
		if (!guestPiece?.title.trim()) return;
		const { title, composer, arranger, publisher, duration } = guestPiece;
		const clean = (text: string) => text.trim() || undefined;
		// The guests' own piece: the first guest leads it.
		const guest = performers.find((performer) => performer.guest)?.short;
		entries.push({
			orchestra: guest ?? newOrchestra,
			key: nextKey++,
			piece: title.trim(),
			title: title.trim(),
			subtitle: clean(composer),
			duration: parseDuration(duration),
			notes: '',
			composer: clean(composer),
			arranger: clean(arranger),
			publisher: clean(publisher),
			durationText: clean(duration)
		});
		guestPiece = null;
		regroup();
	}
	// svelte-ignore state_referenced_locally
	const saved = payload;
	guardUnsaved(() => payload !== saved && !saving.busy && !sharing.busy);

	/** Back to where planners came from. */
	const planningUrl = $derived(`/kalender/${encodeURIComponent(data.concert.id)}?planung=programm`);

	/** The piece whose note, players and movements are unfolded: one at a time, so the list stays a list. */
	let adjusting = $state<number | null>(null);

	// Unfolded for an empty programme, and for a link to the piece wishes.
	// svelte-ignore state_referenced_locally
	let suggesting = $state(!entries.length);
	onMount(() => {
		if (page.url.hash === '#vorschlaege') suggesting = true;
	});

	// Suggestions taken into the programme; on saving, their wishes become "geplant".
	let takenWishes = $state<string[]>([]);
	type Suggestion = Extract<typeof data, { state: 'ready' }>['suggestions']['wished'][number];
	const inProgram = $derived(new Set(entries.map((entry) => entry.piece)));
	const open = (list: Suggestion[]) => list.filter((s) => !s.name || !inProgram.has(s.name));
	function take(suggestion: Suggestion) {
		if (!suggestion.name) return;
		add({ name: suggestion.name, title: suggestion.title, subtitle: suggestion.subtitle, duration: suggestion.duration });
		takenWishes.push(...suggestion.wishIds);
	}
	const year = (key?: string) => key?.slice(0, 4);

	// A piece that isn't in the archive yet, typed into the search (#192).
	type Pickable = { name: string; title: string; composer?: string; subtitle?: string; duration?: number };
	let creating = $state<{ title: string; composer: string; catalogue: string } | null>(null);
	let serverSimilar = $state<Pickable[]>([]);
	const creatingPiece = new FormState();
	const similar = $derived<Pickable[]>(
		creating && data.state === 'ready' ? similarPieces(creating, data.pieces).filter((piece) => !inProgram.has(piece.name)) : []
	);
	const shownSimilar = $derived(similar.length ? similar : serverSimilar);
	const composers = $derived(
		data.state === 'ready' ? [...new Set(data.pieces.flatMap((piece) => piece.composer || []))].sort((a, b) => a.localeCompare(b)) : []
	);
	function startCreating() {
		creating = { title: query.trim(), composer: '', catalogue: '' };
		serverSimilar = [];
		query = '';
	}
	function takeSimilar(piece: Pickable) {
		add(piece);
		creating = null;
	}
</script>

<Title title={t.editor.edit} />

<Crumbs
	items={[
		{ href: '/kalender', label: t.concerts.title },
		{ href: planningUrl, label: data.concert.title }
	]}
/>

<header class="head">
	<h1>{t.editor.title(data.concert.title)}</h1>
	<p>{t.editor.lead}</p>
</header>

{#if data.state !== 'ready'}
	<p class="notice">{t.editor.notInSheet}</p>
{:else}
	{#if form?.message}<p class="message" role="alert">{form.message}</p>{/if}

	{#if data.sharedFrom}
		<p class="shared">
			<Icon name="link" size={16} />
			<span>
				{t.editor.sharedFrom(data.sharedFrom.title)}
				<a href="/kalender/{encodeURIComponent(data.sharedFrom.id)}/programm">{t.editor.editSource}</a>.
				{t.editor.ownProgram}
			</span>
		</p>
	{:else if data.sharedWith.length}
		<p class="shared">
			<Icon name="link" size={16} />
			<span>{t.editor.sharedWith(data.sharedWith.map((other) => t.common.quote(other.title)).join(', '))}</span>
		</p>
	{/if}

	<div class="search">
		<label class="field">
			<Icon name="search" size={18} />
			<input
				bind:value={query}
				type="search"
				placeholder={t.editor.search}
				aria-label={t.editor.search}
				autocomplete="off"
				spellcheck="false"
				onkeydown={(event) => {
					if (event.key === 'Enter' && matches[0]) {
						event.preventDefault();
						add(matches[0]);
					}
				}}
			/>
		</label>
		{#if query}
			<ul class="results">
				{#each matches as piece (piece.name)}
					<li>
						<button type="button" onclick={() => add(piece)}>
							<Icon name="plus" size={16} />
							<span>
								<strong>{piece.title}</strong>
								{#if piece.subtitle}<span class="muted">{piece.subtitle}</span>{/if}
							</span>
						</button>
					</li>
				{:else}
					<li class="none">{t.editor.noResults}</li>
				{/each}
				{#if data.canAddPieces && query.trim()}
					<li class="create">
						<button type="button" onclick={startCreating}>
							<Icon name="plus" size={16} />
							<span><strong>{t.editor.newPiece(query.trim())}</strong></span>
						</button>
					</li>
				{/if}
			</ul>
		{/if}
	</div>

	{#if creating}
		<form
			class="new-piece"
			method="POST"
			action="?/newPiece"
			use:enhance={creatingPiece.submit({
				onSuccess: (result) => {
					const outcome = result?.newPiece as { piece?: Pickable; similar?: Pickable[] } | undefined;
					if (outcome?.piece) takeSimilar(outcome.piece);
					else serverSimilar = outcome?.similar ?? [];
				}
			})}
		>
			<h2>{t.editor.newPieceTitle}</h2>
			<p class="muted">{t.editor.newPieceLead}</p>
			{#if form?.newPiece && 'error' in form.newPiece}<p class="message" role="alert">{form.newPiece.error}</p>{/if}
			<label class="input">
				{t.archive.pieceTitle}
				<input name="title" required maxlength="200" bind:value={creating.title} autocomplete="off" />
			</label>
			<label class="input">
				{t.archive.composer}
				<input name="composer" maxlength="200" bind:value={creating.composer} aria-label={t.archive.composer} list="known-composers" autocomplete="off" />
				<ComposerUsual value={creating.composer} use={(name) => creating && (creating.composer = name)} />
			</label>
			<datalist id="known-composers">
				{#each composers as composer (composer)}<option value={composer}></option>{/each}
			</datalist>
			<label class="input">
				{t.archive.catalogue}
				<input name="catalogue" maxlength="200" bind:value={creating.catalogue} autocomplete="off" />
			</label>
			{#if shownSimilar.length}
				<div class="similar" role="status">
					<h3>{t.editor.similarTitle}</h3>
					<ul>
						{#each shownSimilar as piece (piece.name)}
							<li>
								<span class="body">
									<strong>{piece.title}</strong>
									{#if piece.subtitle}<span class="muted">{piece.subtitle}</span>{/if}
								</span>
								<button type="button" class="take" onclick={() => takeSimilar(piece)}>
									<Icon name="plus" size={16} /><span>{t.editor.similarTake}</span>
								</button>
							</li>
						{/each}
					</ul>
				</div>
				<input type="hidden" name="anyway" value="1" />
			{/if}
			<div class="new-actions">
				<button class="button" class:secondary={shownSimilar.length > 0} disabled={creatingPiece.busy}>
					<Icon name="plus" size={16} />{shownSimilar.length ? t.editor.newPieceAnyway : t.editor.newPieceSave}
				</button>
				<button type="button" class="cancel link" onclick={() => (creating = null)}>{t.reports.cancel}</button>
			</div>
		</form>
	{/if}

	{#if data.guests}
		{#if guestPiece}
			<form
				class="new-piece"
				onsubmit={(event) => {
					event.preventDefault();
					addGuestPiece();
				}}
			>
				<h2>{t.partners.guestPiece}</h2>
				<p class="muted">{t.partners.guestPieceLead}</p>
				<label class="input">
					{t.partners.guestTitle}
					<input required maxlength="300" bind:value={guestPiece.title} autocomplete="off" />
				</label>
				<label class="input">
					{t.partners.guestComposer}
					<input maxlength="300" bind:value={guestPiece.composer} aria-label={t.partners.guestComposer} autocomplete="off" />
					<ComposerUsual value={guestPiece.composer} use={(name) => guestPiece && (guestPiece.composer = name)} />
				</label>
				<label class="input">
					{t.partners.guestArranger}
					<input maxlength="300" bind:value={guestPiece.arranger} autocomplete="off" />
				</label>
				<label class="input">
					{t.partners.guestPublisher}
					<input maxlength="300" bind:value={guestPiece.publisher} autocomplete="off" />
				</label>
				<label class="input">
					{t.partners.guestDuration}
					<input maxlength="20" bind:value={guestPiece.duration} inputmode="numeric" autocomplete="off" />
				</label>
				<div class="new-actions">
					<button class="button"><Icon name="plus" size={16} />{t.partners.guestAdd}</button>
					<button type="button" class="cancel link" onclick={() => (guestPiece = null)}>{t.reports.cancel}</button>
				</div>
			</form>
		{:else}
			<button type="button" class="guest-add" onclick={() => (guestPiece = { title: query.trim(), composer: '', arranger: '', publisher: '', duration: '' })}>
				<Icon name="plus" size={16} />{t.partners.guestPiece}
			</button>
		{/if}
	{/if}

	{#if data.suggestions.wished.length || data.suggestions.longAgo.length}
		<details class="ui-card ui-disclosure suggestions" id="vorschlaege" bind:open={suggesting}>
			<summary>
				<Icon name="bulb" size={16} />{t.editor.suggestions}
				{#if data.suggestions.wished.length}<span class="count">{data.suggestions.wished.length}</span>{/if}
			</summary>
			{#if data.suggestions.genres.length}
				<p class="muted small">{t.editor.genres(data.suggestions.genres.join(', '))}</p>
			{/if}
			{#snippet list(items: Suggestion[])}
				<ul class="suggestion-list">
					{#each open(items) as suggestion (suggestion.pieceId ?? suggestion.title)}
						<li>
							<span class="body">
								<strong>{suggestion.title}</strong>
								<span class="hints">
									{#if suggestion.votes}<span class="tag accent">{t.wishes.votes(suggestion.votes)}</span>{/if}
									{#if suggestion.forThisConcert}<span class="tag accent">{t.editor.forThisConcert}</span>{/if}
									{#if suggestion.lastPlayed}<span class="tag">{t.editor.lastPlayed(year(suggestion.lastPlayed) ?? '')}</span>{/if}
									{#if suggestion.genre}<span class="tag" class:new={suggestion.newGenre}>{suggestion.genre}{suggestion.newGenre ? ` · ${t.editor.newGenre}` : ''}</span>{/if}
									{#if suggestion.status && suggestion.status !== 'ok'}<span class="tag warn">{t.pieces.status[suggestion.status]}</span>{/if}
									{#if !suggestion.name}<span class="tag">{t.editor.notInArchive}</span>{/if}
								</span>
							</span>
							{#if suggestion.name}
								<button type="button" class="take" onclick={() => take(suggestion)} title={t.editor.take}>
									<Icon name="plus" size={16} /><span>{t.editor.take}</span>
								</button>
							{/if}
						</li>
					{/each}
				</ul>
			{/snippet}
			{#if open(data.suggestions.wished).length}
				<h3>{t.editor.wished}</h3>
				{@render list(data.suggestions.wished)}
			{/if}
			{#if open(data.suggestions.longAgo).length}
				<h3>{t.editor.longAgo}</h3>
				{@render list(data.suggestions.longAgo)}
			{/if}
		</details>
	{/if}

	{#if entries.length}
		{#each groups as group, g (group.lead || g)}
			{#if performers.length}<h2 class="group">{t.editor.orchestraTab(nameOf(group.lead))}</h2>{/if}
		<ol class="entries">
			{#each group.entries as entry (entry.key)}
				{@const i = entries.indexOf(entry)}
				<li
					animate:flip={{ duration: 180 }}
					class:dragging={dragged === i}
					ondragover={(event) => {
						event.preventDefault();
						if (dragged !== null && dragged !== i && leadOf(entries[dragged]) === leadOf(entry)) {
							move(dragged, i);
							dragged = i;
						}
					}}
					ondrop={(event) => event.preventDefault()}
				>
					<span
						class="handle"
						draggable="true"
						role="button"
						tabindex="-1"
						aria-hidden="true"
						ondragstart={(event) => {
							dragged = i;
							event.dataTransfer?.setData('text/plain', String(i));
						}}
						ondragend={() => (dragged = null)}
					>
						<Icon name="grip" size={18} />
					</span>
					<span class="number">{i + 1}</span>
					<span class="body">
						<strong>{entry.title}{#if entry.composer}<span class="tag">{t.partners.guestTag}</span>{/if}</strong>
						{#if entry.subtitle || entry.duration}
							<span class="muted">{[entry.subtitle, entry.duration && formatDuration(entry.duration)].filter(Boolean).join(' · ')}</span>
						{/if}
						{#if adjusting !== entry.key && (entry.notes || alongOf(entry).length)}
							<!-- What's set stays in view while the fields are folded. -->
							<span class="hints">
								{#if entry.notes}<span class="tag accent">{entry.notes}</span>{/if}
								{#if performers.length && alongOf(entry).length}<span class="tag accent">{t.partners.with(alongOf(entry).map(nameOf))}</span>{/if}
							</span>
						{/if}
						{#if adjusting === entry.key}
						<span class="adjust" id="anpassen-{entry.key}">
						<input
							class="note"
							bind:value={entry.notes}
							placeholder={t.editor.notePlaceholder}
							aria-label="{t.editor.noteLabel}: {entry.title}"
							maxlength="300"
						/>
						{#if performers.length}
							{@const lead = leadOf(entry)}
							{@const along = alongOf(entry)}
							<span class="performers">
								<label>
									<span class="muted">{t.editor.playedBy}</span>
									<select value={lead} onchange={(event) => setLead(entry, event.currentTarget.value)} aria-label="{t.editor.playedBy}: {entry.title}">
										{#each performers as performer (performer.short)}<option value={performer.short}>{performer.name}</option>{/each}
										{#if !performers.some((performer) => performer.short === lead)}<option value={lead}>{lead}</option>{/if}
									</select>
								</label>
								<span class="movements" role="group" aria-label="{t.editor.playsAlong}: {entry.title}">
									<span class="muted">{t.editor.playsAlong}</span>
									{#each performers.filter((performer) => performer.short !== lead) as performer (performer.short)}
										<button type="button" aria-pressed={along.includes(performer.short)} onclick={() => toggleAlong(entry, performer.short)}>{performer.name}</button>
									{/each}
								</span>
							</span>
						{/if}
						{#if movements.has(entry.piece)}
							{@const all = movements.get(entry.piece) ?? []}
							{@const named = pickedIn(entry.notes, all)}
							{@const numbered = all.every((choice) => choice.number !== undefined)}
							{@const heading = numbered ? t.editor.movements : t.editor.sections}
							<span class="movements" role="group" aria-label="{heading}: {entry.title}">
								<span class="muted">{heading}</span>
								{#each all as choice (choice.number ?? choice.label)}
									<button type="button" aria-pressed={named.includes(choice)} aria-label={choice.label} onclick={() => toggleSection(entry, all, choice)}>{choice.number ?? choice.label}</button>
								{/each}
								{#if !named.length}<span class="muted">{numbered ? t.editor.allMovements : t.editor.allSections}</span>{/if}
							</span>
						{/if}
						<button type="button" class="remove" onclick={() => entries.splice(i, 1)}><Icon name="trash" size={16} />{t.editor.remove}</button>
						</span>
						{/if}
					</span>
					<span class="actions">
						<button type="button" onclick={() => move(i, i - 1)} disabled={group.entries[0] === entry} title={t.editor.up} aria-label={t.editor.up}>
							<Icon name="up" size={18} />
						</button>
						<button
							type="button"
							onclick={() => move(i, i + 1)}
							disabled={group.entries.at(-1) === entry}
							title={t.editor.down}
							aria-label={t.editor.down}
						>
							<Icon name="down" size={18} />
						</button>
						<button
							type="button"
							aria-expanded={adjusting === entry.key}
							aria-controls="anpassen-{entry.key}"
							onclick={() => (adjusting = adjusting === entry.key ? null : entry.key)}
							title={t.editor.adjust(entry.title)}
							aria-label={t.editor.adjust(entry.title)}
						>
							<Icon name="dots" size={18} />
						</button>
					</span>
				</li>
			{/each}
		</ol>
		{/each}
	{:else}
		<p class="notice">{t.editor.empty}</p>
	{/if}

	<SaveBar action="?/save" {saving} cancelUrl={planningUrl}>
		{#snippet note()}
			{#if entries.length}<Icon name="clock" size={16} />{length.known ? t.duration.total(roundMinutes(length.seconds), length.missing) : t.duration.unknown}{/if}
		{/snippet}
		<input type="hidden" name="entries" value={payload} />
		<input type="hidden" name="version" value={data.version} />
		<input type="hidden" name="wishes" value={takenWishes.join(',')} />
	</SaveBar>

	{#if data.shareOptions.length && !data.sharedWith.length}
		<details class="ui-card ui-disclosure share" open={!entries.length && !data.sharedFrom}>
			<summary><Icon name="link" size={16} />{t.editor.share}</summary>
			<p class="muted small">{t.editor.shareLead}</p>
			<form method="POST" action="?/share" use:enhance={sharing.submit()}>
				<input type="hidden" name="version" value={data.version} />
				<label class="select">
					<span class="muted">{t.editor.shareSource}</span>
					<select name="source" required>
						{#each data.shareOptions as option (option.name)}
							<option value={option.name} selected={option.name === data.sharedFrom?.title}>
								{option.title}{option.label ? ` · ${option.label}` : ''} · {t.editor.shareCount(option.count)}
							</option>
						{/each}
					</select>
				</label>
				<button class="button secondary" disabled={sharing.busy}><Icon name="link" size={16} />{t.editor.shareButton}</button>
			</form>
			{#if data.entries.length && !data.sharedFrom}<p class="muted small">{t.editor.shareReplaces}</p>{/if}
		</details>
	{/if}
{/if}

<style>

	.head {
		display: grid;
		gap: var(--space-2);
		margin-bottom: var(--space-4);
	}

	.head p,
	.muted {
		color: var(--text-muted);
	}

	.muted {
		font-size: var(--text-sm);
	}

	.search {
		position: relative;
		margin-bottom: var(--space-4);
	}

	.field {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		height: 48px;
		padding: 0 var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--surface);
		color: var(--text-muted);
	}

	.field:focus-within {
		border-color: var(--accent);
		box-shadow: 0 0 0 4px var(--accent-soft);
	}

	.field input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		outline: 0;
		background: none;
		color: var(--text);
		font: inherit;
	}

	.results {
		position: absolute;
		z-index: 5;
		top: calc(100% + 6px);
		left: 0;
		right: 0;
		margin: 0;
		padding: var(--space-1);
		list-style: none;
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		background: var(--surface);
		box-shadow: var(--shadow);
	}

	.results button {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		padding: var(--space-2) var(--space-3);
		border: 0;
		border-radius: var(--radius-control);
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.results button:hover,
	.results button:focus-visible {
		background: var(--surface-2);
	}

	.results button span {
		display: grid;
	}

	.none {
		padding: var(--space-3);
		color: var(--text-muted);
	}

	.entries {
		margin: 0 0 var(--space-4);
		padding: 0;
		list-style: none;
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		background: var(--surface);
		overflow: clip;
	}

	.entries li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-3);
		background: var(--surface);
	}

	.entries li + li {
		border-top: 1px solid var(--border);
	}

	.entries li.dragging {
		opacity: 0.5;
	}

	.handle {
		display: grid;
		color: var(--text-muted);
		cursor: grab;
	}

	.number {
		width: 1.5rem;
		color: var(--accent);
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 700;
		text-align: right;
	}

	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2px;
		flex: 1;
		min-width: 0;
	}

	.body strong {
		overflow-wrap: anywhere;
	}

	.note {
		max-width: 320px;
		height: 32px;
		margin-top: var(--space-1);
		padding: 0 var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-s);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
	}

	.group {
		margin: var(--space-4) 0 var(--space-2);
		font-size: var(--text-md);
	}

	.performers {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		margin-top: var(--space-1);
		font-size: var(--text-sm);
	}

	.performers label {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}

	.performers select {
		height: 34px;
		padding: 0 var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-s);
		background: var(--bg);
		color: var(--text);
		font: inherit;
	}

	.performers .movements {
		margin-top: 0;
	}

	.movements {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
		margin-top: var(--space-1);
		font-size: var(--text-sm);
	}

	.movements button {
		min-width: 34px;
		height: 34px;
		padding: 0 var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		cursor: pointer;
	}

	.movements button[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--accent);
		font-weight: 700;
	}

	.actions {
		display: flex;
		flex: none;
	}

	.actions button {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}

	.actions button:hover:not(:disabled) {
		background: var(--surface-2);
		color: var(--text);
	}

	.actions button:disabled {
		opacity: 0.3;
		cursor: default;
	}

	.adjust {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
		margin-top: var(--space-1);
	}

	.adjust .note {
		width: 100%;
		margin-top: 0;
	}

	.adjust .remove {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: 34px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--danger);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}

	form {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}

	.button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-5);
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--accent);
		color: var(--accent-contrast);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.button:disabled {
		opacity: 0.6;
		cursor: progress;
	}

	.cancel {
		color: var(--text-muted);
		font-weight: 500;
	}

	.notice,
	.message {
		margin-bottom: var(--space-4);
		padding: var(--space-4);
		border-radius: var(--radius-m);
	}

	.notice {
		border: 1px dashed var(--border);
		color: var(--text-muted);
	}

	.message {
		background: color-mix(in oklab, var(--danger) 10%, transparent);
	}

	.guest-add {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-4);
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.body strong .tag {
		margin-left: var(--space-2);
		vertical-align: middle;
	}

	.shared {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		margin-bottom: var(--space-4);
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-m);
		background: var(--accent-soft);
	}

	.shared :global(svg) {
		flex: none;
		margin-top: 3px;
		color: var(--accent);
	}

	.shared a {
		color: var(--accent);
		font-weight: 600;
	}

	.share {
		margin-top: var(--space-6);
	}

	.share form {
		flex-wrap: wrap;
		align-items: flex-end;
		margin-top: var(--space-3);
	}

	.select {
		display: grid;
		gap: var(--space-1);
		flex: 1 1 260px;
		min-width: 0;
	}

	.select select {
		width: 100%;
		height: 40px;
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-control);
		background: var(--bg);
		color: var(--text);
		font: inherit;
	}

	.button.secondary {
		border: 1px solid var(--border);
		background: var(--bg);
		color: var(--accent);
	}

	@media (max-width: 560px) {
		.handle {
			display: none;
		}
	}

	.suggestions {
		margin-bottom: var(--space-4);
	}

	.suggestions .count {
		padding: 0 var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-2xs);
	}

	.suggestions h3 {
		margin: var(--space-3) 0 var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.small {
		margin: var(--space-2) 0 0;
		font-size: var(--text-xs);
	}

	.suggestion-list {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.suggestion-list li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) 0;
	}

	.suggestion-list li + li {
		border-top: 1px solid var(--border);
	}

	.suggestion-list .body {
		display: grid;
		gap: 2px;
		flex: 1;
		min-width: 0;
	}

	.hints {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}

	.tag {
		padding: 0 6px;
		border-radius: var(--radius-xs);
		background: var(--surface-2);
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 600;
	}

	.tag.accent,
	.tag.new {
		background: var(--accent-soft);
		color: var(--accent);
	}

	.tag.warn {
		color: var(--warn);
	}

	.take {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		height: 32px;
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--bg);
		color: var(--accent);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 600;
		cursor: pointer;
	}

	@media (max-width: 480px) {
		.take span {
			display: none;
		}
	}

	.results .create {
		border-top: 1px solid var(--border);
		margin-top: var(--space-1);
		padding-top: var(--space-1);
	}

	.results .create button {
		color: var(--accent);
	}

	.new-piece {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		align-items: end;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
		padding: var(--space-4);
		border: 1px solid var(--accent);
		border-radius: var(--radius-m);
		background: var(--surface);
	}

	.new-piece h2,
	.new-piece > p,
	.similar,
	.new-actions {
		grid-column: 1 / -1;
	}

	.new-piece h2 {
		font-size: var(--text-md);
	}

	.new-piece .message {
		margin: 0;
	}

	.input {
		display: grid;
		gap: var(--space-1);
		font-size: max(var(--control-min), var(--text-sm));
		font-weight: 600;
	}

	.input input {
		height: 40px;
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-control);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-weight: 400;
	}

	.similar {
		padding: var(--space-3);
		border-radius: var(--radius-m);
		background: var(--accent-soft);
	}

	.similar h3 {
		margin-bottom: var(--space-2);
		font-size: var(--text-md);
	}

	.similar ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.similar li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.new-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-4);
	}

	.cancel.link {
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		font-weight: 500;
		cursor: pointer;
	}
</style>
