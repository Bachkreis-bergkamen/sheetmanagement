<script lang="ts">
	import { enhance } from '$app/forms';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import InstrumentGlyph from '#lib/components/InstrumentGlyph.svelte';
	import StandInLinks from '#lib/components/StandInLinks.svelte';
	import StepIn from '#lib/components/StepIn.svelte';
	import SeatingChart from '#lib/components/SeatingChart.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { glyphOf } from '#lib/music/instrument-glyph.ts';
	import { instrumentLabel } from '#lib/music/instrument-label.ts';
	import { formatInstrument } from '#lib/music/my-parts.ts';
	import { initialsOf, NAME_LENGTH, NO_EDITS, rosterFromSignups, sectionsFromSignups, type RosterChair } from '#lib/signups/seating.ts';

	let { data, form } = $props();

	const saving = new FormState();
	const submit = saving.submit();
	const eventUrl = $derived(`/kalender/${encodeURIComponent(data.id)}`);
	let withMaybe = $state(true);
	/** The empty chair someone is looked for (#616); from "Wer kommt?" with ?stimme=…, right away. */
	const stepIn = $derived(data.state === 'ready' ? data.stepIn : null);
	// svelte-ignore state_referenced_locally
	let chairToFill = $state(stepIn?.asked ?? null);

	const families = new Map(config.instruments.map((instrument) => [instrument.name, instrument.family]));
	const order = config.instruments.map((instrument) => instrument.name);
	const partName = (instrument: string, number?: number) => formatInstrument({ instrument, numbers: number ? [number] : [] });
	const chairTitle = (chair: RosterChair) =>
		chair.free
			? `${chair.part}: ${t.bestuhlung.free}`
			: chair.name
				? `${chair.name} · ${chair.part}${chair.answer === 'maybe' ? ` (${t.bestuhlung.maybe})` : ''}`
				: t.bestuhlung.emptyChair(chair.part);
	const common = $derived({
		people: data.state === 'ready' ? data.people : [],
		edits: data.state === 'ready' ? data.edits : NO_EDITS,
		needed: data.state === 'ready' ? data.needed : [],
		withMaybe,
		familyOf: (name: string) => families.get(name),
		partName,
		order
	});
	const sections = $derived(
		sectionsFromSignups({
			...common,
			abbr: (name) => t.seating.abbr[name] ?? instrumentLabel(name).slice(0, 3),
			chairTitle,
			sectionTitle: partName,
			initials: initialsOf
		})
	);
	const roster = $derived(rosterFromSignups(common));
	const chairs = $derived(roster.flatMap((section) => section.chairs));
	const counts = $derived({
		yes: chairs.filter((chair) => chair.answer === 'yes').length,
		maybe: chairs.filter((chair) => chair.answer === 'maybe').length,
		empty: chairs.filter((chair) => !chair.name && !chair.free).length,
		free: chairs.filter((chair) => chair.free).length
	});
	const anyMaybe = $derived(data.state === 'ready' && data.people.some((person) => person.answer === 'maybe'));

	/** Two to a stand, front first: "Pult 1". */
	const stands = (list: RosterChair[]) => Array.from({ length: Math.ceil(list.length / 2) }, (_, i) => list.slice(i * 2, i * 2 + 2));
</script>

<Title title={t.bestuhlung.pageTitle(data.title)} />

<Crumbs
	items={[
		{ href: '/kalender', label: t.concerts.title },
		{ href: eventUrl, label: data.title }
	]}
/>

<header class="head">
	<h1>{t.bestuhlung.pageTitle(data.title)}</h1>
	<p class="muted">{data.date}</p>
</header>

{#if data.state === 'not-set-up'}
	<p class="msg info">{t.bestuhlung.notSetUp}</p>
{:else}
	<p class="lead">{t.bestuhlung.lead}</p>
	{#if form?.message}<p class="msg error" role="alert">{form.message}</p>{/if}
	<div class="tools">
		<p class="summary" aria-live="polite">{t.bestuhlung.summary(counts.yes, counts.maybe, counts.empty, counts.free)}</p>
		{#if anyMaybe}
			<label class="toggle"><input type="checkbox" bind:checked={withMaybe} />{t.bestuhlung.withMaybe}</label>
		{/if}
		<button type="button" class="btn ghost" onclick={() => print()}><Icon name="print" size={16} />{t.bestuhlung.print}</button>
	</div>

	{#if sections.length}
		<SeatingChart {sections} most={40} conductor={{ title: t.bestuhlung.conductor, short: t.bestuhlung.conductorShort, warn: false }} />
	{:else}
		<p class="msg info">{t.bestuhlung.nobody}</p>
	{/if}

	{#if roster.length}
		<section class="roster" aria-labelledby="roster-title">
			<h2 class="ui-label" id="roster-title">{t.bestuhlung.roster}</h2>
			<div class="sections">
				{#each roster as section (section.id)}
					<section class="section">
						<div class="section-head">
							<h3><InstrumentGlyph glyph={glyphOf(section.instrument)} size={18} />{section.label}</h3>
							<form method="POST" action="?/addFree" use:enhance={submit}>
								<input type="hidden" name="section" value={section.id} />
								<input type="hidden" name="at" value={section.chairs.length} />
								<button class="btn ghost small" disabled={saving.busy}>
									<Icon name="plus" size={14} />{t.bestuhlung.addFree}<span class="sr-only"> ({section.label})</span>
								</button>
							</form>
						</div>
						<ol>
							{#if section.family === 'streicher'}
								{#each stands(section.chairs) as stand, i (i)}
									<li>
										<span class="part">{t.bestuhlung.stand(i + 1)}</span>
										<span class="names">
											{#each stand as chair, j (j)}{#if j}<span class="sep" aria-hidden="true"> · </span>{/if}{@render who(chair, section.instrument)}{/each}
										</span>
									</li>
								{/each}
							{:else}
								{#each section.chairs as chair, i (i)}
									<li><span class="part">{chair.free ? section.label : chair.part}</span><span class="names">{@render who(chair, section.instrument)}</span></li>
								{/each}
							{/if}
						</ol>
					</section>
				{/each}
			</div>
			{#if data.noInstrument.length}<p class="muted">{t.bestuhlung.noInstrument(data.noInstrument.join(', '))}</p>{/if}
			{#if data.open}<p class="muted">{t.bestuhlung.open(data.open)}</p>{/if}
		</section>
	{/if}

	<!-- Someone who didn't answer in the app: a guest, an extra, a yes by phone. -->
	<section class="add" aria-labelledby="add-title">
		<h2 class="ui-label" id="add-title">{t.bestuhlung.addPerson}</h2>
		<p class="muted">{t.bestuhlung.addPersonLead}</p>
		<form class="add-form" method="POST" action="?/addPerson" use:enhance={saving.submit({ reset: true })}>
			<label class="field grow">
				{t.bestuhlung.name}
				<input name="name" required maxlength={NAME_LENGTH} autocomplete="off" />
			</label>
			<label class="field">
				{t.bestuhlung.instrument}
				<select name="instrument" required>
					{#each data.instruments.common as name (name)}<option value={name}>{instrumentLabel(name)}</option>{/each}
					{#if data.instruments.more.length && data.instruments.common.length}
						<optgroup label="…">
							{#each data.instruments.more as name (name)}<option value={name}>{instrumentLabel(name)}</option>{/each}
						</optgroup>
					{:else}
						{#each data.instruments.more as name (name)}<option value={name}>{instrumentLabel(name)}</option>{/each}
					{/if}
				</select>
			</label>
			<label class="field">
				{t.bestuhlung.part}
				<select name="number">
					<option value="">–</option>
					{#each [1, 2, 3, 4] as n (n)}<option value={n}>{n}</option>{/each}
				</select>
			</label>
			<button class="btn" disabled={saving.busy}><Icon name="plus" size={16} />{t.bestuhlung.add}</button>
		</form>
	</section>

	{#if data.links}<StandInLinks people={data.links} concert={data.title} />{/if}
{/if}

{#if stepIn && chairToFill}
	{#key chairToFill}<StepIn people={stepIn.people} chair={chairToFill} concert={stepIn.concert} onclose={() => (chairToFill = null)} />{/key}
{/if}

{#snippet who(chair: RosterChair, instrument: string)}
	{#if chair.free}
		<span class="free">{t.bestuhlung.free}</span>
		<span class="controls">
			{#each [{ by: -1, icon: 'up', label: t.bestuhlung.moveUp }, { by: 1, icon: 'down', label: t.bestuhlung.moveDown }] as move (move.by)}
				<form method="POST" action="?/moveFree" use:enhance={submit}>
					<input type="hidden" name="id" value={chair.free} />
					<input type="hidden" name="by" value={move.by} />
					<button class="icon-btn" disabled={saving.busy} title={move.label} aria-label={move.label}><Icon name={move.icon as 'up' | 'down'} size={14} /></button>
				</form>
			{/each}
			<form method="POST" action="?/removeFree" use:enhance={submit}>
				<input type="hidden" name="id" value={chair.free} />
				<button class="icon-btn" disabled={saving.busy} title={t.bestuhlung.remove(t.bestuhlung.free)} aria-label={t.bestuhlung.remove(t.bestuhlung.free)}><Icon name="x" size={14} /></button>
			</form>
		</span>
	{:else if chair.name}
		<span class:maybe={chair.answer === 'maybe'}>{chair.name}</span>{#if chair.answer === 'maybe'}{' '}<span class="tag">({t.bestuhlung.maybe})</span>{/if}
		{#if chair.manual}
			{' '}<span class="tag">({t.bestuhlung.manual})</span>
			<span class="controls">
				<form method="POST" action="?/removePerson" use:enhance={submit}>
					<input type="hidden" name="id" value={chair.manual} />
					<button class="icon-btn" disabled={saving.busy} title={t.bestuhlung.remove(chair.name)} aria-label={t.bestuhlung.remove(chair.name)}><Icon name="x" size={14} /></button>
				</form>
			</span>
		{/if}
	{:else}
		<span class="empty">{t.bestuhlung.empty}</span>
		{#if stepIn}<button type="button" class="btn ghost small no-print" onclick={() => (chairToFill = { instrument, part: chair.part })}>{t.bestuhlung.stepIn.ask}<span class="sr-only"> ({chair.part})</span></button>{/if}
	{/if}
{/snippet}

<style>
	.head {
		display: grid;
		gap: var(--space-1);
		margin-bottom: var(--space-4);
	}

	.muted,
	.lead {
		color: var(--text-muted);
	}

	.lead {
		margin-bottom: var(--space-4);
	}

	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-4);
	}

	.summary {
		margin: 0;
		margin-right: auto;
		font-weight: 600;
	}

	.toggle {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.roster,
	.add {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-6);
	}

	.sections {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
		gap: var(--space-4);
	}

	.section {
		break-inside: avoid;
	}

	.section-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: var(--space-1);
	}

	h3 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-size: var(--text-base);
	}

	.small {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: var(--text-sm);
	}

	/* The parts in one column, the names lined up beside them. */
	ol {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 2px var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: contents;
	}

	.part {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.names {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 4px;
	}

	.controls {
		display: inline-flex;
		gap: 2px;
	}

	.controls form {
		display: contents;
	}

	.icon-btn {
		display: inline-grid;
		place-items: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 1px solid var(--border);
		border-radius: 6px;
		background: var(--surface);
		color: var(--text-muted);
		cursor: pointer;
	}

	.icon-btn:hover {
		color: var(--text);
	}

	.maybe {
		font-style: italic;
	}

	.tag,
	.free {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.free {
		font-style: italic;
	}

	.empty {
		color: var(--warn);
		font-weight: 600;
	}

	.add-form {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3);
	}

	.field {
		display: grid;
		gap: var(--space-1);
		font-size: var(--text-sm);
	}

	.field.grow {
		flex: 1 1 14rem;
	}

	@media print {
		.tools button,
		.toggle,
		.lead,
		.add,
		.controls,
		.section-head form {
			display: none;
		}
	}
</style>
