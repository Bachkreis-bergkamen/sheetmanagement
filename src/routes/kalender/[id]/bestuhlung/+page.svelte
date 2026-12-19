<script lang="ts">
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import InstrumentGlyph from '#lib/components/InstrumentGlyph.svelte';
	import SeatingChart from '#lib/components/SeatingChart.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { glyphOf } from '#lib/music/instrument-glyph.ts';
	import { instrumentLabel } from '#lib/music/instrument-label.ts';
	import { formatInstrument } from '#lib/music/my-parts.ts';
	import { initialsOf, rosterFromSignups, sectionsFromSignups, type RosterChair } from '#lib/signups/seating.ts';

	let { data } = $props();

	const eventUrl = $derived(`/kalender/${encodeURIComponent(data.id)}`);
	let withMaybe = $state(true);

	const families = new Map(config.instruments.map((instrument) => [instrument.name, instrument.family]));
	const order = config.instruments.map((instrument) => instrument.name);
	const partName = (instrument: string, number?: number) => formatInstrument({ instrument, numbers: number ? [number] : [] });
	const chairTitle = (chair: RosterChair) =>
		chair.name ? `${chair.name} · ${chair.part}${chair.answer === 'maybe' ? ` (${t.bestuhlung.maybe})` : ''}` : t.bestuhlung.emptyChair(chair.part);
	const common = $derived({
		people: data.state === 'ready' ? data.people : [],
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
		empty: chairs.filter((chair) => !chair.name).length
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
{:else if !chairs.length && !data.noInstrument.length}
	<p class="msg info">{t.bestuhlung.nobody}</p>
{:else}
	<p class="lead">{t.bestuhlung.lead}</p>
	<div class="tools">
		<p class="summary" aria-live="polite">{t.bestuhlung.summary(counts.yes, counts.maybe, counts.empty)}</p>
		{#if anyMaybe}
			<label class="toggle"><input type="checkbox" bind:checked={withMaybe} />{t.bestuhlung.withMaybe}</label>
		{/if}
		<button type="button" class="btn ghost" onclick={() => print()}><Icon name="print" size={16} />{t.bestuhlung.print}</button>
	</div>

	{#if sections.length}
		<SeatingChart {sections} most={40} conductor={{ title: t.bestuhlung.conductor, short: t.bestuhlung.conductorShort, warn: false }} />
	{/if}

	<section class="roster" aria-labelledby="roster-title">
		<h2 class="ui-label" id="roster-title">{t.bestuhlung.roster}</h2>
		<div class="sections">
			{#each roster as section (section.id)}
				<section class="section">
					<h3><InstrumentGlyph glyph={glyphOf(section.instrument)} size={18} />{section.label}</h3>
					<ol>
						{#if section.family === 'streicher'}
							{#each stands(section.chairs) as stand, i (i)}
								<li>
									<span class="part">{t.bestuhlung.stand(i + 1)}</span>
									<span class="names">
										{#each stand as chair, j (j)}{#if j}<span class="sep" aria-hidden="true"> · </span>{/if}{@render who(chair)}{/each}
									</span>
								</li>
							{/each}
						{:else}
							{#each section.chairs as chair, i (i)}
								<li><span class="part">{chair.part}</span><span class="names">{@render who(chair)}</span></li>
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

{#snippet who(chair: RosterChair)}
	{#if chair.name}
		<span class:maybe={chair.answer === 'maybe'}>{chair.name}</span>{#if chair.answer === 'maybe'}{' '}<span class="tag">({t.bestuhlung.maybe})</span>{/if}
	{:else}
		<span class="empty">{t.bestuhlung.empty}</span>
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

	.roster {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-6);
	}

	.sections {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
		gap: var(--space-4);
	}

	.section {
		break-inside: avoid;
	}

	h3 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-1);
		font-size: var(--text-base);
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

	.maybe {
		font-style: italic;
	}

	.tag {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.empty {
		color: var(--warn);
		font-weight: 600;
	}

	@media print {
		.tools button,
		.toggle,
		.lead {
			display: none;
		}
	}
</style>
