<script lang="ts">
	import { tick } from 'svelte';
	import { config } from '#lib/config/index.ts';
	import type { InstrumentFamily } from '#lib/config/types.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { glyphOf } from '#lib/music/instrument-glyph.ts';
	import { instrumentLabel } from '#lib/music/instrument-label.ts';
	import { foldFamily, searchInstruments } from '#lib/music/instrument-list.ts';
	import { marksText, pickedVoices, readInstrumentation, scoredVoices, unreadEntries, voiceText, writeInstrumentation, type PickedVoice } from '#lib/music/instrumentation.ts';
	import { commonInstruments, PART_NUMBERS } from '#lib/music/my-parts.ts';
	import Icon from './Icon.svelte';
	import InstrumentGlyph from './InstrumentGlyph.svelte';
	import ScoreViewer from './ScoreViewer.svelte';

	/**
	 * A piece's Besetzung (#249): the chosen instruments as chips, and one panel to change them,
	 * every instrument by family, tapped on and off, its parts (I–IV) right beside it. Kept as the
	 * sheet's text ("Flöte 1 & 2; Oboe"), in the instruments' order like a score, sent as `name`.
	 * What it can't read stays as written. Follows `value` when it changes from outside: the
	 * Besetzung read from the score (Vorschläge → "Aus den Noten lesen"). With a score, the panel
	 * shows its first page beside the list, where the first system names every instrument; any
	 * other part (a percussion part, to see what it holds) opens there too, from its instrument.
	 * The Besetzung the parts there are spell (`fromParts`) can be taken over in one tap.
	 * A generic part (Percussion, Chor) can name what each of its parts holds:
	 * "Percussion 1: Triangel & Becken".
	 */
	let {
		value = $bindable(''),
		name,
		label,
		instruments: all,
		sheets = [],
		fromParts = ''
	}: {
		value: string;
		name: string;
		label: string;
		instruments: string[];
		/** The piece's PDFs, the score first, each with the instruments it is for. */
		sheets?: { id: string; label: string; score: boolean; voices: { instrument: string; numbers: number[] }[] }[];
		/** The Besetzung read from the parts' names; empty without parts. */
		fromParts?: string;
	} = $props();

	/** The PDF shown beside the list: the score unless a part was opened. */
	let viewing = $state<string | null>(null);
	const sheet = $derived(sheets.find((each) => each.id === viewing) ?? sheets[0] ?? null);
	/** A part of the instrument (and number) to open beside the list. */
	const partOf = (n: string, part = 0) =>
		sheets.find((each) => !each.score && each.voices.some((voice) => voice.instrument === n && (!part || !voice.numbers.length || voice.numbers.includes(part))));
	let aside = $state<HTMLElement>();
	async function view(id: string) {
		viewing = id;
		await tick();
		// On a phone the music is above the list: brought into view.
		aside?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	}

	// Scores and reductions are files, not a voice of the Besetzung.
	const instruments = $derived(all.filter((n) => config.instruments.find((instrument) => instrument.name === n)?.family !== 'partitur'));

	const uid = $props.id();
	const ROMAN = ['', 'I', 'II', 'III', 'IV'];
	const order = $derived(new Map(instruments.map((n, i) => [n, i])));
	const sorted = <T extends { instrument: string }>(voices: T[]) => [...voices].sort((a, b) => (order.get(a.instrument) ?? 999) - (order.get(b.instrument) ?? 999));

	// svelte-ignore state_referenced_locally
	let voices = $state<PickedVoice[]>(pickedVoices(readInstrumentation(value, config)));
	const unread = $derived(unreadEntries(value, config));
	const scored = $derived(scoredVoices(sorted(voices)));
	const written = $derived(writeInstrumentation(scored, unread));
	/** The parts' Besetzung as this field would write it (in score order), so it matches once taken over; entries the config can't read stay. */
	const fromPartsWritten = $derived(fromParts ? writeInstrumentation(scoredVoices(sorted(pickedVoices(readInstrumentation(fromParts, config)))), unreadEntries(fromParts, config)) : '');

	// The voices write the text; a new text from outside (not their own) is read again.
	// svelte-ignore state_referenced_locally
	let last = written;
	$effect(() => {
		if (written !== last) {
			last = written;
			value = written;
		}
	});
	$effect(() => {
		if (value !== last && value !== written) {
			last = value;
			voices = pickedVoices(readInstrumentation(value, config));
		}
	});

	const chosen = (n: string) => voices.find((voice) => voice.instrument === n);
	const toggle = (n: string) => (voices = chosen(n) ? voices.filter((voice) => voice.instrument !== n) : [...voices, { instrument: n, numbers: [], held: {} }]);
	function number(n: string, part: number) {
		const voice = chosen(n);
		if (!voice) return;
		const had = voice.numbers.length;
		voice.numbers = voice.numbers.includes(part) ? voice.numbers.filter((m) => m !== part) : [...voice.numbers, part].sort();
		// What the part without a number named goes to its first number, and back.
		if (!had && voice.held[0]) voice.held = { [part]: voice.held[0] };
		else if (had && !voice.numbers.length && voice.held[part]) voice.held = { 0: voice.held[part] };
		else if (!voice.numbers.includes(part)) delete voice.held[part];
		// A key of its own goes the same way: to the first number, back, or away with the number.
		if (voice.keyOf) {
			if (!had && voice.keyOf[0] !== undefined) voice.keyOf = { [part]: voice.keyOf[0] };
			else if (had && !voice.numbers.length && voice.keyOf[part] !== undefined) voice.keyOf = { 0: voice.keyOf[part] };
			else if (!voice.numbers.includes(part)) delete voice.keyOf[part];
		}
		// Who else plays it and "ad lib." the same way (#457).
		if (voice.marks) {
			if (!had && voice.marks[0]) voice.marks = { ...voice.marks, 0: {}, [part]: voice.marks[0] };
			else if (had && !voice.numbers.length && voice.marks[part]) voice.marks = { ...voice.marks, [part]: {}, 0: voice.marks[part] };
			else if (!voice.numbers.includes(part)) delete voice.marks[part];
		}
		if (voice.solo) voice.tutti = voice.numbers.length > 0;
	}

	/** Whether all of the instrument's parts are optional ("ad lib."), and the switch for it. */
	const isOptional = (voice: PickedVoice) => partsOf(voice).every((part) => voice.marks?.[part]?.optional);
	function toggleOptional(voice: PickedVoice) {
		const optional = isOptional(voice) ? undefined : true;
		voice.marks = { ...voice.marks, ...Object.fromEntries(partsOf(voice).map((part) => [part, { ...voice.marks?.[part], optional }])) };
	}
	/** Who else plays the instrument's parts, each named once. */
	const subsOf = (voice: PickedVoice) => [...new Map(partsOf(voice).flatMap((part) => (voice.marks?.[part]?.subs ?? []).map((sub) => [marksText({ subs: [sub] }).trim(), sub] as const))).keys()];
	function dropSub(voice: PickedVoice, text: string) {
		for (const part of partsOf(voice)) {
			const marks = voice.marks?.[part];
			if (!marks?.subs) continue;
			const left = marks.subs.filter((sub) => marksText({ subs: [sub] }).trim() !== text);
			voice.marks = { ...voice.marks, [part]: { ...marks, subs: left.length ? left : undefined } };
		}
	}

	/** The keys an instrument's parts may be in, the usual one first; and the one the piece's are in. */
	const keysOf = (n: string) => info.get(n)?.keys ?? [];
	function setKey(n: string, key: string) {
		const voice = chosen(n);
		if (!voice) return;
		// One key for the whole row again, the soloist's too.
		voice.key = key === keysOf(n)[0] ? undefined : key;
		voice.keyOf = undefined;
		voice.soloKey = undefined;
	}

	/** A soloist for the instrument; the section plays too while it has numbers. */
	function solo(n: string) {
		const voice = chosen(n);
		if (!voice) return;
		voice.solo = !voice.solo;
		voice.tutti = voice.numbers.length > 0;
	}

	// ---------- What a generic part holds ----------

	const holdable = (n: string) => info.get(n)?.holds?.filter((held) => all.includes(held)) ?? [];
	const partsOf = (voice: PickedVoice) => (voice.numbers.length ? voice.numbers : [0]);
	function hold(n: string, part: number, held: string) {
		const voice = chosen(n);
		if (!voice || !held) return;
		const now = voice.held[part] ?? [];
		if (!now.includes(held)) voice.held = { ...voice.held, [part]: [...now, held] };
	}
	/**
	 * Instruments chosen on their own that this generic part could hold: "Triangel" beside
	 * "Percussion", offered to move in rather than picked again from the list.
	 */
	const loose = (n: string, part: number) =>
		// A generic part chosen on its own (Mallet Percussion beside Percussion) stays a part of its own.
		holdable(n).filter((h) => h !== n && chosen(h) && !info.get(h)?.holds?.length && !(chosen(n)?.held[part] ?? []).includes(h));
	/** Moves an instrument chosen on its own into a part of a generic one: it's played from there now. */
	function moveInto(n: string, part: number, held: string) {
		if (held === n || !holdable(n).includes(held)) return;
		hold(n, part, held);
		voices = voices.filter((voice) => voice.instrument !== held);
	}
	/** The instrument being dragged from the list onto a generic part, and the part it is over. */
	let dragged = $state<string | null>(null);
	let over = $state<string | null>(null);
	const canHoldDragged = (n: string) => !!dragged && dragged !== n && holdable(n).includes(dragged);
	/** Whether a chosen instrument could go into another chosen generic part, so it may be dragged. */
	const movable = (h: string) => voices.some((voice) => voice.instrument !== h && holdable(voice.instrument).includes(h));
	function unhold(n: string, part: number, held: string) {
		const voice = chosen(n);
		if (!voice) return;
		voice.held = { ...voice.held, [part]: (voice.held[part] ?? []).filter((h) => h !== held) };
	}
	/** The other number of the part that already holds this instrument: one plays it, so a tap moves it. */
	const heldElsewhere = (n: string, part: number, h: string) =>
		partsOf(chosen(n)!).find((other) => other !== part && (chosen(n)?.held[other] ?? []).includes(h));
	/** A tile in the tray tapped: in or out of this part, moved from another number or from on its own. */
	function toggleHeld(n: string, part: number, h: string) {
		const voice = chosen(n);
		if (!voice) return;
		if ((voice.held[part] ?? []).includes(h)) return unhold(n, part, h);
		const other = heldElsewhere(n, part, h);
		if (other !== undefined) unhold(n, other, h);
		if (loose(n, part).includes(h)) moveInto(n, part, h);
		else hold(n, part, h);
	}

	/** The part whose tray is open ("Percussion:1"), its search, and its folded rare instruments. */
	let tray = $state<string | null>(null);
	let trayQuery = $state('');
	let trayAll = $state(false);
	function openTray(key: string) {
		tray = tray === key ? null : key;
		trayQuery = '';
		trayAll = false;
	}
	/** How many of what a part may hold its tray offers before "N weitere": the first in the config's order. */
	const TRAY_USUAL = 10;
	/**
	 * What a part may hold, for its tray: what it holds and what's chosen on its own first, then the
	 * usual ones (the config lists them first); the rest folded away until asked for or searched.
	 */
	function trayList(n: string, part: number): { shown: string[]; folded: number } {
		const options = holdable(n).filter((h) => h !== n);
		if (trayQuery.trim()) return { shown: searchInstruments(options, trayQuery, info, common), folded: 0 };
		const held = chosen(n)?.held[part] ?? [];
		const first = (h: string) => held.includes(h) || loose(n, part).includes(h) || heldElsewhere(n, part, h) !== undefined;
		const rest = options.filter((h) => !first(h));
		if (trayAll || rest.length <= TRAY_USUAL + 2) return { shown: [...options.filter(first), ...rest], folded: 0 };
		return { shown: [...options.filter(first), ...rest.slice(0, TRAY_USUAL)], folded: rest.length - TRAY_USUAL };
	}

	// ---------- The panel ----------

	let dialog = $state<HTMLDialogElement>();
	let search = $state<HTMLInputElement>();
	let query = $state('');
	/** The score is opened (and drawn at the panel's width) only while the panel is open. */
	let showing = $state(false);

	const info = $derived(new Map(config.instruments.map((instrument) => [instrument.name, instrument])));
	const familyLabel = (f: InstrumentFamily) => (f === 'partitur' ? t.piece.groups.featured : t.piece.groups[f]);
	const common = new Set(commonInstruments(config));
	/** Families whose rare instruments are unfolded. */
	let unfolded = $state<string[]>([]);

	/**
	 * By family, like a score, a big family's rare instruments folded away (the percussion);
	 * a search lists what matches, the usual instruments first.
	 */
	const sections = $derived.by(() => {
		if (query.trim()) return [{ label: '', names: searchInstruments(instruments, query, info, common), folded: [] as string[] }];
		const families: { label: string; names: string[]; folded: string[] }[] = [];
		for (const n of instruments) {
			const heading = familyLabel(info.get(n)?.family ?? 'sonstige');
			const section = families.find((s) => s.label === heading);
			if (section) section.names.push(n);
			else families.push({ label: heading, names: [n], folded: [] });
		}
		return families.map((section) => {
			if (unfolded.includes(section.label)) return section;
			const { shown, folded } = foldFamily(section.names, common, (n) => !!chosen(n));
			return { label: section.label, names: shown, folded };
		});
	});

	async function open() {
		query = '';
		unfolded = [];
		dialog?.showModal();
		showing = true;
		await tick();
		if (matchMedia('(pointer: fine)').matches) search?.focus();
	}
</script>

<div class="instrumentation" role="group" aria-labelledby="{uid}-label">
	<span class="caption" id="{uid}-label">{label}</span>
	<input type="hidden" {name} value={written} />

	<div class="chosen">
		{#each scored as voice (voiceText(voice))}
			<span class="chip">
				<InstrumentGlyph glyph={glyphOf(voice.instrument)} size={18} />
				{voiceText(voice)}
				<button type="button" class="drop" aria-label={t.instruments.removeNamed(voiceText(voice))} onclick={() => toggle(voice.instrument)}><Icon name="x" size={12} /></button>
			</span>
		{/each}
		<button type="button" class="btn small secondary" onclick={open}>
			<Icon name={voices.length ? 'edit' : 'plus'} size={14} />{voices.length ? t.instruments.change : t.instruments.choose}
		</button>
		{#if fromPartsWritten && fromPartsWritten !== written}
			<button type="button" class="btn small ghost" title={t.instruments.fromPartsHint(fromPartsWritten)} onclick={() => (value = fromPartsWritten)}>
				<Icon name="parts" size={14} />{t.instruments.fromParts}
			</button>
		{/if}
	</div>
	{#if fromPartsWritten && fromPartsWritten !== written}<p class="from-parts">{t.instruments.fromPartsHint(fromPartsWritten)}</p>{/if}
	{#if unread.length}<p class="unread">{t.pieceEditor.unreadInstrumentation(unread.join('; '))}</p>{/if}
</div>

<dialog
	bind:this={dialog}
	class="panel"
	class:split={!!sheet}
	aria-labelledby="{uid}-title"
	onclose={() => (showing = false)}
	onclick={(event) => {
		if (event.target === dialog) dialog?.close();
	}}
>
	<header>
		<h2 id="{uid}-title">{label}</h2>
		<button type="button" class="close" aria-label={t.filters.close} onclick={() => dialog?.close()}><Icon name="x" size={18} /></button>
	</header>
	<div class="body">
	<div class="picker">
	<label class="search">
		<Icon name="search" size={16} />
		<input bind:this={search} bind:value={query} type="search" placeholder={t.instruments.search} aria-label={t.instruments.search} autocomplete="off" />
	</label>

	<div class="list">
		{#each sections as section (section.label)}
			<section>
				{#if section.label}<h3>{section.label}</h3>{/if}
				{#each section.names as n (n)}
					{@const voice = chosen(n)}
					<div class="item" class:on={!!voice}>
						<button
							type="button"
							class="pick"
							aria-pressed={!!voice}
							onclick={() => toggle(n)}
							draggable={!!voice && movable(n)}
							title={voice && movable(n) ? t.instruments.dragHint : undefined}
							ondragstart={(event) => {
								dragged = n;
								event.dataTransfer?.setData('text/plain', n);
								if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
							}}
							ondragend={() => ((dragged = null), (over = null))}
						>
							<span class="plate"><InstrumentGlyph glyph={glyphOf(n)} size={24} /></span>
							<span class="name">{instrumentLabel(n)}</span>
							<span class="tick" aria-hidden="true"><Icon name="check" size={14} /></span>
						</button>
						<!-- The parts, once it's in: none chosen means it has one part, or all of them. -->
						{#if voice}
							<span class="numbers" role="group" aria-label="{t.instruments.numbers}: {instrumentLabel(n)}" title={t.instruments.numbersHint}>
								{#each PART_NUMBERS as part (part)}
									<button type="button" class="number" aria-pressed={voice.numbers.includes(part)} onclick={() => number(n, part)}>{ROMAN[part]}</button>
								{/each}
								<button type="button" class="number solo" aria-pressed={!!voice.solo} title={t.instruments.soloHint} onclick={() => solo(n)}>{t.instruments.solo}</button>
								<button type="button" class="number solo" aria-pressed={isOptional(voice)} title={t.instruments.optionalHint} onclick={() => toggleOptional(voice)}>{t.instruments.optional}</button>
								{#if keysOf(n).length > 1 || voice.key}
									{@const keys = [...new Set([...keysOf(n), ...(voice.key ? [voice.key] : [])])]}
									<select
										class="number key"
										class:other={!!voice.key}
										aria-label="{t.instruments.key}: {instrumentLabel(n)}"
										title={t.instruments.keyHint}
										value={voice.key ?? keys[0]}
										onchange={(event) => setKey(n, event.currentTarget.value)}
									>
										{#each keys as key (key)}<option value={key}>{t.instruments.inKey(key)}</option>{/each}
									</select>
								{/if}
								{#if partOf(n)}
									{@const found = partOf(n)!}
									<button type="button" class="number view" class:on={sheet?.id === found.id} aria-label={t.instruments.viewPart(found.label)} title={t.instruments.viewPart(found.label)} onclick={() => view(found.id)}><Icon name="eye" size={14} /></button>
								{/if}
							</span>
							<!-- Who else can play it, from the parts' names: "(auch Geige 3)". -->
							{#if subsOf(voice).length}
								<div class="holds">
									<div class="held">
										{#each subsOf(voice) as text (text)}
											<span class="chip small">
												{text.slice(1, -1)}
												<button type="button" class="drop" aria-label={t.instruments.dropSubstitute(text.slice(1, -1))} onclick={() => dropSub(voice, text)}><Icon name="x" size={12} /></button>
											</span>
										{/each}
									</div>
								</div>
							{/if}
							<!-- A generic part: what each of its parts holds, "Percussion I: Triangel & Becken". -->
							{#if holdable(n).length}
								<div class="holds">
									{#each partsOf(voice) as part (part)}
										{@const held = voice.held[part] ?? []}
										{@const where = `${instrumentLabel(n)}${part ? ` ${ROMAN[part]}` : ''}`}
										{@const key = `${n}:${part}`}
										<div
											class="held"
											class:target={canHoldDragged(n)}
											class:over={over === `${n}:${part}`}
											role="group"
											aria-label={t.instruments.holdsOf(where)}
											ondragover={(event) => {
												if (!canHoldDragged(n)) return;
												event.preventDefault();
												over = `${n}:${part}`;
											}}
											ondragleave={() => {
												if (over === `${n}:${part}`) over = null;
											}}
											ondrop={(event) => {
												event.preventDefault();
												if (dragged) moveInto(n, part, dragged);
												dragged = null;
												over = null;
											}}
										>
											<span class="which" class:roman={!!part}>{part ? ROMAN[part] : t.instruments.holds}</span>
											{#if part && partOf(n, part) && partOf(n, part) !== partOf(n)}
												{@const found = partOf(n, part)!}
												<button type="button" class="view-held" aria-label={t.instruments.viewPart(found.label)} title={t.instruments.viewPart(found.label)} onclick={() => view(found.id)}><Icon name="eye" size={12} /></button>
											{/if}
											{#each held as h (h)}
												<span class="chip small">
													<InstrumentGlyph glyph={glyphOf(h)} size={14} />
													{instrumentLabel(h)}
													<button type="button" class="drop" aria-label={t.instruments.removeNamed(instrumentLabel(h))} onclick={() => unhold(n, part, h)}><Icon name="x" size={12} /></button>
												</span>
											{/each}
											<button type="button" class="add-held" aria-expanded={tray === key} aria-controls="{uid}-tray-{key}" onclick={() => openTray(key)}>
												<Icon name={tray === key ? 'check' : 'plus'} size={12} />{tray === key ? t.instruments.done : t.instruments.addHeld}
											</button>
											<!-- What's chosen on its own and could be played from this part, one tap to move it in. -->
											{#if tray !== key && loose(n, part).length}
												<span class="suggest">
													<span class="which">{t.instruments.suggestHeld}</span>
													{#each loose(n, part) as h (h)}
														<button type="button" class="suggestion" aria-label={t.instruments.moveInto(instrumentLabel(h), where)} onclick={() => moveInto(n, part, h)}>
															<Icon name="plus" size={12} />{instrumentLabel(h)}
														</button>
													{/each}
												</span>
											{/if}
											<!-- The tray: every instrument this part may hold as a tile, tapped on and off. -->
											{#if tray === key}
												{@const list = trayList(n, part)}
												<div class="tray" id="{uid}-tray-{key}" role="group" aria-label={t.instruments.heldPick(where)}>
													{#if holdable(n).length > 8}
														<label class="search small">
															<Icon name="search" size={14} />
															<input bind:value={trayQuery} type="search" placeholder={t.instruments.heldSearch} aria-label={t.instruments.heldSearch} autocomplete="off" />
														</label>
													{/if}
													<div class="tiles">
														{#each list.shown as h (h)}
															{@const on = held.includes(h)}
															{@const other = heldElsewhere(n, part, h)}
															{@const alone = !on && loose(n, part).includes(h)}
															<button
																type="button"
																class="tile"
																aria-pressed={on}
																title={other !== undefined ? t.instruments.heldIn(instrumentLabel(h), `${instrumentLabel(n)} ${ROMAN[other]}`) : alone ? t.instruments.moveInto(instrumentLabel(h), where) : undefined}
																onclick={() => toggleHeld(n, part, h)}
															>
																<InstrumentGlyph glyph={glyphOf(h)} size={22} />
																<span class="tile-name">{instrumentLabel(h)}</span>
																{#if other !== undefined}<span class="badge">{ROMAN[other] || '–'}</span>{:else if alone}<span class="badge">{t.instruments.heldAlone}</span>{/if}
															</button>
														{:else}
															<p class="none">{t.instruments.none(trayQuery.trim())}</p>
														{/each}
													</div>
													{#if list.folded}
														<button type="button" class="more" onclick={() => (trayAll = true)}><Icon name="plus" size={14} />{t.instruments.moreIn(list.folded)}</button>
													{/if}
												</div>
											{/if}
										</div>
									{/each}
								</div>
							{/if}
						{/if}
					</div>
				{/each}
				{#if section.folded.length}
					<button type="button" class="more" onclick={() => (unfolded = [...unfolded, section.label])}>
						<Icon name="plus" size={14} />{t.instruments.moreIn(section.folded.length)}
					</button>
				{/if}
			</section>
		{:else}
			<p class="none">{t.instruments.none(query.trim())}</p>
		{/each}
	</div>
	</div>
	{#if sheet && showing}
		<aside class="score" bind:this={aside} aria-label={sheet.score ? t.instruments.score(sheet.label) : t.instruments.sheet(sheet.label)}>
			{#if sheets.length > 1}
				<label class="sheet-pick">
					<span>{t.instruments.sheetPick}</span>
					<select value={sheet.id} onchange={(event) => view(event.currentTarget.value)}>
						{#each sheets as each (each.id)}<option value={each.id}>{each.label}</option>{/each}
					</select>
				</label>
			{/if}
			<ScoreViewer fileId={sheet.id} hint={sheet.score ? t.instruments.scoreHint : undefined} />
		</aside>
	{/if}
	</div>

	<footer>
		<span class="summary">{t.instruments.chosen(voices.length)}</span>
		<button type="button" class="btn" onclick={() => dialog?.close()}><Icon name="check" size={16} />{t.instruments.done}</button>
	</footer>
</dialog>

<style>
	.instrumentation {
		display: grid;
		gap: var(--space-2);
	}

	.from-parts {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.sheet-pick {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
		font-size: var(--text-sm);
	}

	.sheet-pick span {
		color: var(--text-muted);
		white-space: nowrap;
	}

	.sheet-pick select {
		flex: 1;
		min-width: 0;
	}

	.number.view {
		display: inline-grid;
		place-items: center;
	}

	.number.view.on {
		border-color: var(--accent);
		color: var(--accent);
	}

	.view-held {
		display: inline-grid;
		place-items: center;
		width: 26px;
		height: 26px;
		padding: 0;
		border: 1px solid var(--hairline);
		border-radius: 50%;
		background: var(--surface);
		color: var(--text-muted);
		cursor: pointer;
	}

	.view-held:hover {
		color: var(--accent);
		border-color: var(--accent);
	}

	.caption {
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.chosen {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 34px;
		padding: 0 4px 0 10px;
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--surface);
		color: var(--text);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.chip :global(svg) {
		color: var(--text-muted);
	}

	.drop {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}

	.drop:hover {
		background: var(--surface-2);
		color: var(--danger);
	}

	.unread {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	/* ---------- The panel: a sheet on phones, a card in the middle on wide screens ---------- */

	.panel {
		position: fixed;
		inset: auto 0 0;
		display: none;
		width: 100%;
		max-width: none;
		height: min(86dvh, 720px);
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: var(--radius-l) var(--radius-l) 0 0;
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-raised);
	}

	.panel[open] {
		display: grid;
		grid-template-rows: auto 1fr auto;
		animation: sheet-in 0.25s var(--ease);
	}

	.panel::backdrop {
		background: var(--scrim);
	}

	@media (min-width: 721px) {
		.panel {
			inset: 0;
			width: min(560px, calc(100vw - 2 * var(--space-6)));
			height: min(80dvh, 720px);
			margin: auto;
			border-radius: var(--radius-l);
		}
	}

	/* With the score: its first page beside the list on wide screens, above it on phones. */
	.body,
	.picker {
		display: grid;
		grid-template-rows: auto 1fr;
		min-height: 0;
	}

	.body {
		grid-template-rows: auto minmax(0, 1fr);
	}

	/* On phones the score comes first, above the list. */
	.score {
		order: -1;
		max-height: 38dvh;
		overflow: auto;
		margin: 0 var(--space-5) var(--space-3);
		overscroll-behavior: contain;
	}

	@media (min-width: 900px) {
		.panel.split {
			width: min(1240px, calc(100vw - 2 * var(--space-6)));
			height: min(90dvh, 960px);
		}

		/* Choosing on the left, the score's first page on the right. */
		.split .body {
			grid-template-columns: minmax(320px, 1fr) minmax(0, 1.4fr);
			grid-template-rows: minmax(0, 1fr);
		}

		.split .score {
			order: 0;
			max-height: none;
			margin: 0 var(--space-5) var(--space-4) 0;
			padding-left: var(--space-4);
			border-left: 1px solid var(--hairline);
		}

		/* The pane scrolls, not a box inside it. */
		.split .score :global(.box) {
			max-height: none;
		}
	}

	@keyframes sheet-in {
		from {
			translate: 0 24px;
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.panel[open] {
			animation: none;
		}
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-4) var(--space-4) var(--space-2) var(--space-5);
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.close {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		color: var(--text-muted);
		cursor: pointer;
	}

	.search {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 var(--space-5) var(--space-2);
		padding: 0 var(--space-3);
		height: 42px;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.search:focus-within {
		outline: 2px solid var(--accent);
	}

	.search input {
		flex: 1;
		min-width: 0;
		border: 0;
		outline: 0;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: max(16px, var(--text-base));
	}

	.list {
		overflow-y: auto;
		padding: 0 var(--space-5) var(--space-4);
		overscroll-behavior: contain;
	}

	h3 {
		margin: var(--space-4) 0 var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 650;
		letter-spacing: 0.07em;
		text-transform: uppercase;
	}

	.item {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		margin: 0 calc(-1 * var(--space-2));
		padding: 2px var(--space-2);
		border-radius: var(--radius-control);
		transition: background var(--fast) var(--ease);
	}

	.item.on {
		background: var(--accent-soft);
	}

	/* The name keeps room to be read; on a phone the part buttons wrap below it. */
	.pick {
		display: flex;
		flex: 1 1 10rem;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
		min-height: var(--tap);
		padding: 0;
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.plate {
		display: grid;
		flex: none;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.item.on .plate {
		background: var(--surface);
		color: var(--accent);
	}

	.name {
		flex: 1;
		min-width: 0;
		font-weight: 500;
	}

	.item.on .name {
		font-weight: 650;
	}

	.tick {
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border: 1.5px solid var(--border);
		border-radius: var(--radius-xs);
		color: transparent;
	}

	.item.on .tick {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.numbers {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 4px;
		margin-left: auto;
	}

	.number {
		width: 36px;
		height: 32px;
		border: 1px solid var(--border);
		border-radius: var(--radius-s);
		background: var(--surface);
		color: var(--text-muted);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.number[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.number.solo {
		width: auto;
		margin-left: 4px;
		padding: 0 10px;
	}

	/* The key: quiet while it's the usual one, marked when the piece's parts are in another. */
	.number.key {
		width: auto;
		padding: 0 6px;
	}

	.number.key.other {
		border-color: var(--accent);
		color: var(--accent);
	}

	.none {
		color: var(--text-muted);
	}

	/* What a generic part holds: one line per part, under its name. */
	.holds {
		display: grid;
		flex-basis: 100%;
		gap: var(--space-1);
		padding: 0 0 var(--space-2) calc(36px + var(--space-3));
	}

	.held {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.which {
		min-width: 2.2em;
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.chip.small {
		min-height: 28px;
		padding-left: 8px;
		font-size: var(--text-xs);
	}

	.held.target {
		margin: -2px;
		padding: 2px;
		border-radius: var(--radius-s);
		outline: 1.5px dashed var(--accent);
	}

	.held.over {
		background: var(--surface);
	}

	.pick[draggable='true'] {
		cursor: grab;
	}

	.suggest {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
	}

	.suggestion {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 28px;
		padding: 0 10px 0 8px;
		border: 1px dashed var(--accent);
		border-radius: var(--radius-pill);
		background: none;
		color: var(--accent);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 600;
		cursor: pointer;
	}

	.suggestion:hover {
		background: var(--surface);
	}

	.which.roman {
		display: grid;
		place-items: center;
		min-width: 28px;
		height: 28px;
		border-radius: var(--radius-s);
		background: var(--surface);
		color: var(--accent);
	}

	.chip.small :global(svg) {
		flex: none;
	}

	.add-held {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 28px;
		padding: 0 10px 0 8px;
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 600;
		cursor: pointer;
	}

	.add-held:hover {
		border-color: var(--accent);
		color: var(--accent);
	}

	.add-held[aria-expanded='true'] {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-contrast);
	}

	/* The tray under a part: its instruments as tiles, on a card of their own. */
	.tray {
		display: grid;
		flex-basis: 100%;
		gap: var(--space-2);
		margin-top: 2px;
		padding: var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface);
		box-shadow: inset 0 0 0 1px var(--hairline);
		animation: tray-in 0.18s var(--ease);
	}

	@keyframes tray-in {
		from {
			translate: 0 -4px;
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.tray {
			animation: none;
		}
	}

	.search.small {
		height: 36px;
		margin: 0;
	}

	.search.small input {
		font-size: max(16px, var(--text-sm));
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		gap: 6px;
	}

	.tile {
		position: relative;
		display: grid;
		justify-items: center;
		align-content: center;
		gap: 4px;
		min-height: 68px;
		padding: var(--space-2) 6px;
		border: 1px solid var(--border);
		border-radius: var(--radius-control);
		background: var(--surface);
		color: var(--text-muted);
		font: inherit;
		cursor: pointer;
		transition:
			background var(--fast) var(--ease),
			border-color var(--fast) var(--ease);
	}

	.tile:hover {
		border-color: var(--accent);
	}

	.tile[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.tile-name {
		color: var(--text);
		font-size: var(--text-xs);
		font-weight: 600;
		line-height: 1.2;
		text-align: center;
		overflow-wrap: anywhere;
	}

	.tile[aria-pressed='true'] .tile-name {
		font-weight: 700;
	}

	/* Where it is now: another number of the part, or on its own. */
	.badge {
		position: absolute;
		top: 4px;
		right: 4px;
		padding: 0 5px;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 700;
	}

	.more {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--tap);
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}

	footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-5) calc(var(--space-4) + env(safe-area-inset-bottom));
		border-top: 1px solid var(--hairline);
	}

	.summary {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
</style>
