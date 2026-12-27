<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import AddEventForm from '#lib/components/AddEventForm.svelte';
	import ArchiveConcertForm from '#lib/components/ArchiveConcertForm.svelte';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import DateInfoCard from '#lib/components/DateInfoCard.svelte';
	import EventFacts from '#lib/components/date-page/EventFacts.svelte';
	import EventHead from '#lib/components/date-page/EventHead.svelte';
	import EventProgram from '#lib/components/date-page/EventProgram.svelte';
	import EventRehearsals from '#lib/components/date-page/EventRehearsals.svelte';
	import OpenRehearsal from '#lib/components/date-page/OpenRehearsal.svelte';
	import ProgramSaved from '#lib/components/date-page/ProgramSaved.svelte';
	import Favourites from '#lib/components/date-page/Favourites.svelte';
	import FactRow from '#lib/components/date-page/FactRow.svelte';
	import Section from '#lib/components/date-page/Section.svelte';
	import ToolLinks from '#lib/components/date-page/ToolLinks.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import ProgramList from '#lib/components/ProgramList.svelte';
	import RehearsalNote from '#lib/components/RehearsalNote.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import Signups from '#lib/components/Signups.svelte';
	import Title from '#lib/components/Title.svelte';
	import { shareText, ticketTools } from '#lib/events/date-page.ts';
	import * as t from '#lib/i18n/texts.ts';

	let { data, form } = $props();
	/** The form that changes this date, for those who plan dates, or an archive concert, for those who keep the archive. */
	// svelte-ignore state_referenced_locally
	let editing = $state(page.url.searchParams.has('bearbeiten'));
	let editSaved = $state(false);
	const id = $derived(encodeURIComponent(page.params.id ?? ''));
	const title = $derived(data.kind === 'event' ? data.event.displayTitle : data.archive.title);
	const isConcert = $derived(data.kind === 'archive' || data.event.type === 'konzert');
	const mayEdit = $derived(!!(data.kind === 'event' ? data.editing : data.archiveEdit));

	/** A rehearsal sits below its concert: "Konzerte › Herbstkonzert › Probe". */
	const crumbs = $derived([
		{ href: '/kalender', label: t.concerts.title },
		...(data.kind === 'event' && !isConcert && data.concert
			? [{ href: `/kalender/${encodeURIComponent(data.concert.id)}`, label: data.concert.displayTitle }]
			: [])
	]);

	/** The page's one main action: the member's parts for this concert or rehearsal. */
	const partsUrl = $derived(
		data.kind !== 'event' || data.event.past
			? undefined
			: isConcert
				? data.program.items.length
					? `/meine-noten?konzert=${id}`
					: undefined
				: data.rehearsalPlan.partsUrl
	);
	const share = $derived(
		shareText({
			title,
			when:
				data.kind === 'event'
					? [data.event.date.long, data.event.date.time].filter(Boolean).join(', ')
					: (data.archive.label?.long ?? data.archive.dateText),
			location: data.kind === 'event' ? data.event.location : data.archive.location,
			program: isConcert ? data.program.items : []
		})
	);
	const check = $derived(data.program.check);
	const checkOpen = $derived(check?.filter((item) => !item.ok).length ?? 0);

	/**
	 * Planners get two views of a concert: what every member sees, and "Planung" with
	 * everything to prepare, one row per area (PlanningAreas). Members see one calm page.
	 */
	const planning = $derived(data.kind === 'event' ? data.planning : null);
	// svelte-ignore state_referenced_locally
	let view = $state<'overview' | 'planung'>(page.url.searchParams.has('planung') ? 'planung' : 'overview');
	function changeView(next: 'overview' | 'planung') {
		const url = new URL(page.url.href);
		if (next === 'planung') url.searchParams.set('planung', '');
		else url.searchParams.delete('planung');
		// Linkable, without a new history entry for every switch.
		replaceState(url, {});
	}
	const overview = $derived(!planning || view === 'overview');
	/** Editing links, Drive and suggestions sit inline only where there's no "Planung" to keep them in. */
	const inlineTools = $derived(!planning);
	const tickets = $derived(ticketTools(data.kind === 'event' ? data.tickets : null));
	/** A concert from the archive has no "Planung" of its own: what its planners can still change follows below it. */
	const archivePlanning = $derived(!planning && isConcert && (data.program.partnerForm || data.program.published !== null || data.program.instrumentation));
	const showPlan = $derived(
		data.kind === 'event' &&
			!isConcert &&
			data.event.type !== 'sonstiges' &&
			(data.rehearsalPlan.items.length || data.rehearsalPlan.editUrl || data.rehearsalPlan.partsUrl)
	);
</script>

<Title {title} />

<Crumbs items={crumbs} />

<EventHead {data} {title} {partsUrl} shareText={share} edit={mayEdit ? { open: editing, toggle: () => ((editing = !editing), (editSaved = false)) } : undefined} />

{#if data.kind === 'archive' && data.archiveEdit}
	<div class="edit">
		<ArchiveConcertForm edit={data.archiveEdit} result={form} bind:open={editing} />
	</div>
	{#if page.url.searchParams.has('bearbeitet') && !editing}<p class="ui-saved edit-saved" role="status"><Icon name="check" size={16} />{t.archive.saved}</p>{/if}
{/if}

{#if data.kind === 'event' && data.editing}
	<div class="edit">
		<AddEventForm
			editing
			calendar
			archive={false}
			changeable={data.editing.types}
			writable={data.editing.writable}
			orchestras={data.editing.orchestras}
			concerts={data.editing.concerts}
			today=""
			last={data.editing.last}
			bind:open={editing}
			result={form}
			preset={data.editing.values}
			onsaved={() => ((editing = false), (editSaved = true))}
		/>
	</div>
	{#if editSaved}<p class="ui-saved edit-saved" role="status"><Icon name="check" size={16} />{t.calendar.edit.saved}</p>{/if}
{/if}

{#if planning}
	<div class="views">
		<Segmented
			label={t.concert.views.label}
			options={[
				{ value: 'overview', label: t.concert.views.overview, icon: 'calendar' },
				{ value: 'planung', label: checkOpen ? `${t.concert.views.planning} · ${checkOpen}` : t.concert.views.planning, icon: 'list' }
			]}
			bind:value={view}
			onchange={changeView}
		/>
	</div>
{/if}

{#if overview}
<!-- The one thing every member does here, right below the date (#215): visible without scrolling on a phone. -->
{#if data.kind === 'event' && data.signups}
	{#if data.signups.state === 'ready'}
		<Signups signups={data.signups} result={form} />
	{:else}
		<p class="ui-placeholder signup-hint">{data.signups.state === 'sign-in' ? t.signups.signInNeeded : t.signups.notSetUp}</p>
	{/if}
{/if}

{#if data.kind === 'event' && data.dateInfo}
	<DateInfoCard {...data.dateInfo} result={form} />
{/if}

<EventFacts {data} {isConcert} result={form} />
{/if}

{#snippet areas()}
	<!-- Its own chunk: only planners see it, so members don't load it. -->
	{#await import('#lib/components/date-page/PlanningAreas.svelte') then { default: PlanningAreas }}
		<PlanningAreas {data} {id} result={form} />
	{/await}
{/snippet}

{#if planning && view === 'planung'}
	<ProgramSaved program={data.program} />
	{#if page.url.searchParams.has('probenplan')}<p class="ui-saved" role="status"><Icon name="check" size={16} />{t.rehearsalPlan.saved}</p>{/if}
	{@render areas()}
{/if}

{#if overview && tickets.length}
	<!-- For those who run the sale and the door: on the evening it's the first thing they need. In "Planung" they're with the website. -->
	<Section title={t.tickets.title}><ToolLinks links={tickets} /></Section>
{/if}

{#if overview}
{#if data.kind === 'event' && data.attendance?.kind === 'rehearsal'}
	{@const attendance = data.attendance}
	<Section title={t.attendance.title}>
		{#if data.attendanceSaved}<p class="ui-saved" role="status"><Icon name="check" size={16} />{t.attendance.saved}</p>{/if}
		{#if attendance.state === 'not-set-up'}
			<p class="ui-placeholder">{t.attendance.notSetUp}</p>
		{:else}
			<div class="ui-card">
				<FactRow icon="users" href={attendance.url}>
					<strong>{attendance.of ? t.attendance.present(attendance.present, attendance.of) : t.attendance.notTaken}</strong>
					<span>{attendance.of ? t.attendance.edit : t.attendance.take}</span>
				</FactRow>
			</div>
		{/if}
	</Section>
{/if}

{#if isConcert}
	<EventProgram {id} program={data.program} {inlineTools} result={form} />
{/if}

{#if data.favourites}<Favourites favourites={data.favourites} result={form} />{/if}

{#if data.kind === 'event' && isConcert}
	<EventRehearsals {data} {inlineTools} planSaved={page.url.searchParams.has('probenplan')} />
{:else if data.kind === 'event' && showPlan}
	{@const plan = data.rehearsalPlan}
	{#snippet editPlan()}<a href={plan.editUrl}><Icon name="edit" size={16} />{t.rehearsalPlan.edit}</a>{/snippet}
	<Section title={t.rehearsalPlan.title} actions={plan.editUrl ? editPlan : undefined}>
		{#if plan.items.length}
			<ProgramList items={plan.items} total />
		{:else}
			<p class="ui-placeholder">{t.rehearsalPlan.empty}</p>
		{/if}
	</Section>
{/if}

{#if data.kind === 'event' && data.rehearsalNote}
	<RehearsalNote data={data.rehearsalNote} result={form} />
{/if}

{#if data.kind === 'event' && data.openRehearsal}
	<OpenRehearsal open={data.openRehearsal.open} result={form} />
{/if}
{/if}

{#if archivePlanning}
	<Section title={t.concert.views.planning}>{@render areas()}</Section>
{/if}

<style>
	.edit,
	.edit-saved {
		margin-bottom: var(--space-4);
	}

	.views {
		margin-bottom: var(--space-5);
	}

	.signup-hint {
		margin-bottom: var(--space-6);
	}
</style>
