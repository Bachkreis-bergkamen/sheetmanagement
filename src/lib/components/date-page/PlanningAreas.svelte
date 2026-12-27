<script lang="ts">
	import { onMount } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { AREAS, planningAreas, type AreaKey } from '#lib/events/planning-areas.ts';
	import { ticketTools } from '#lib/events/date-page.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import InstrumentationMatrix from '../InstrumentationMatrix.svelte';
	import AttendanceTable from './AttendanceTable.svelte';
	import DriveCard from './DriveCard.svelte';
	import EventPartners from './EventPartners.svelte';
	import EventPublish from './EventPublish.svelte';
	import ToolLinks from './ToolLinks.svelte';
	import type { DateData, FormResult } from './types.ts';

	/**
	 * Planning a concert, one row per area: where it stands and what's still open at a glance, its
	 * links, forms and tables unfolded in place. Shows only what the viewer may use, so nothing at all for members.
	 */
	let { data, id, result: form }: { data: DateData; /** The concert's id, ready for a link. */ id: string; result: FormResult } = $props();

	const event = $derived(data.kind === 'event' ? data : null);
	const program = $derived(data.program);
	const attendance = $derived(event?.attendance?.kind === 'concert' && event.attendance.table ? event.attendance : null);
	/** "01 | Aktuelles Programm" for each orchestra. */
	const driveGroups = $derived(program.groups.flatMap((group) => (group.drive && group.items.length ? [{ group, drive: group.drive }] : [])));
	const panels = $derived(
		AREAS.filter(
			(key) =>
				({
					programm: driveGroups.length > 0,
					proben: !!attendance,
					noten: !!program.instrumentation,
					mitwirkende: !!program.partnerForm,
					website: program.published !== null,
					drucken: false
				})[key]
		)
	);
	const areas = $derived(
		planningAreas({
			id,
			check: program.check,
			pieces: program.items.length,
			rehearsals: event?.rehearsals.length ?? 0,
			performers: [...program.ours, ...program.partners.map((partner) => partner.name)],
			organizer: program.organizer,
			published: program.published,
			panels,
			tools: event?.planning
				? {
						canEdit: program.canEdit,
						canPrintSet: program.canPrintSet,
						suggestions: program.suggestions,
						jointUrl: program.jointUrl,
						jointNames: program.jointNames,
						rehearsalPlanUrl: event.rehearsalPlan.editUrl,
						addRehearsalUrl: event.addRehearsalUrl,
						attendance: event.planning.attendanceUrl,
						printUrl: event.planning.printUrl,
						reportUrl: event.planning.reportUrl,
						tickets: ticketTools(event.tickets)
					}
				: null
		})
	);
	const open = $derived(program.check?.filter((item) => !item.ok).length ?? 0);

	/** Unfolded from the start: the area a link names, or the one whose form was just sent (without JavaScript). */
	function startOpen(): AreaKey[] {
		const answer = (form ?? {}) as Record<string, unknown>;
		const sent = (...keys: string[]) => keys.some((key) => key in answer);
		return AREAS.filter(
			(key) =>
				page.url.searchParams.get('planung') === key ||
				(key === 'website' && (page.url.searchParams.has('website') || sent('publishSaved', 'publicDetailsSaved', 'publicDetailsError', 'audienceError'))) ||
				(key === 'mitwirkende' && sent('partnersSaved', 'partnersError')) ||
				(key === 'programm' && sent('currentProgram', 'currentProgramError'))
		);
	}
	let unfolded = $state<AreaKey[]>(startOpen());
	/** The orchestra whose Drive folder is being synced. */
	let syncing = $state<string | null>(null);

	// The server never sees "#website"; the row it names unfolds here.
	onMount(() => {
		const named = AREAS.find((key) => page.url.hash === `#${key}` || page.url.hash.startsWith(`#${key}-`));
		if (named && !unfolded.includes(named)) unfolded.push(named);
	});

	function toggle(key: AreaKey) {
		const opening = !unfolded.includes(key);
		unfolded = opening ? [...unfolded, key] : unfolded.filter((other) => other !== key);
		if (!event?.planning) return;
		// Coming back from one of its pages finds the same area open.
		const url = new URL(page.url.href);
		url.searchParams.set('planung', opening ? key : (unfolded.at(-1) ?? ''));
		replaceState(url, {});
	}
</script>

{#if program.check?.length}
	<p class="state" class:done={!open}><Icon name={open ? 'alert' : 'check'} size={18} />{open ? t.check.open(open) : t.check.allDone}</p>
{/if}

<ul class="ui-list areas">
	{#each areas as area (area.key)}
		{@const shown = unfolded.includes(area.key)}
		<li id={area.key}>
			<div class="row" class:folds={area.folds}>
				<span class="icon" class:open={area.open.length}><Icon name={area.icon} size={18} /></span>
				<div class="text">
					<h2>
						{#if area.folds}
							<button type="button" aria-expanded={shown} aria-controls="{area.key}-mehr" onclick={() => toggle(area.key)}>{area.title}</button>
						{:else}
							{area.title}
						{/if}
					</h2>
					{#if area.facts}<p>{area.facts}</p>{/if}
				</div>
				{#if area.action}
					<a class="btn small secondary" href={area.action.href} aria-label={area.action.text}><Icon name={area.action.icon} size={16} />{t.calendar.edit.open}</a>
				{/if}
				<span class="chevron" class:turned={shown}>{#if area.folds}<Icon name="chevron" size={18} />{/if}</span>
				{#if area.open.length}
					<ul class="open-items">
						{#each area.open as item (item.key)}
							<li>
								<Icon name="alert" size={16} />
								{#if item.href}<a href={item.href}>{item.text}</a>{:else}<span>{item.text}</span>{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
			{#if area.folds}
				<!-- Hidden rather than taken out, so what's typed in a form survives folding it. -->
				<div class="panel" id="{area.key}-mehr" hidden={!shown}>
					{#if area.links.length}<ToolLinks links={area.links} />{/if}
					{#if area.key === 'programm' && driveGroups.length}
						<div class="drives">
							{#if program.groups.length > 1}<h3 class="ui-label">{t.currentProgram.title}</h3>{/if}
							{#each driveGroups as { group, drive } (group.orchestra)}
								<DriveCard {group} {drive} heading={program.groups.length > 1 ? group.label : t.currentProgram.title} result={form} bind:syncing />
							{/each}
						</div>
					{:else if area.key === 'proben' && attendance}
						<AttendanceTable summary={attendance} />
					{:else if area.key === 'noten' && program.instrumentation}
						<InstrumentationMatrix {...program.instrumentation} />
					{:else if area.key === 'mitwirkende' && program.partnerForm}
						<EventPartners partnerForm={program.partnerForm} result={form} />
					{:else if area.key === 'website' && program.published !== null}
						<EventPublish {program} ahead={!!event && !event.event.past && !event.event.tentative} result={form}>
							{#if event?.audience}
								<!-- Its own chunk: only organisers of a concert see it, the page stays within its JS budget. -->
								{#await import('./ConcertMail.svelte') then { default: ConcertMail }}
									<ConcertMail mail={event.audience} />
								{/await}
							{/if}
						</EventPublish>
					{/if}
				</div>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.state {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-3) var(--space-1);
		font-weight: 600;
	}

	.state :global(svg) {
		color: var(--warn);
	}

	.state.done :global(svg) {
		color: var(--ok);
	}

	.areas {
		margin-bottom: var(--space-6);
	}

	.row {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		min-height: 64px;
		padding: var(--space-3) var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	.row.folds:hover {
		background: var(--surface-2);
	}

	.icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: var(--radius-control);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.icon.open {
		background: color-mix(in oklab, var(--warn) 14%, transparent);
		color: var(--warn);
	}

	.text {
		flex: 1;
		min-width: 0;
		line-height: 1.35;
	}

	h2 {
		margin: 0;
		font-family: inherit;
		font-size: var(--text-base);
		font-weight: 600;
		letter-spacing: normal;
	}

	h2 button {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	/* The whole row unfolds it; the links in the row lie above. */
	h2 button::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	h2 button:focus-visible {
		outline: none;
	}

	h2 button:focus-visible::after {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
		border-radius: var(--radius-m);
	}

	.text p {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.open-items {
		flex-basis: 100%;
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0 0 0 calc(34px + var(--space-3));
		list-style: none;
		font-size: var(--text-sm);
	}

	.open-items li {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
	}

	.open-items li :global(svg) {
		flex: none;
		margin-top: 2px;
		color: var(--warn);
	}

	.open-items li a {
		position: relative;
		z-index: 1;
		color: var(--accent);
		font-weight: 600;
	}

	.row > .btn {
		position: relative;
		z-index: 1;
		flex: none;
	}

	.chevron {
		display: grid;
		flex: none;
		width: 18px;
		color: var(--text-muted);
		transition: transform var(--fast) var(--ease);
	}

	.chevron.turned {
		transform: rotate(90deg);
	}

	.panel {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		padding: var(--space-2) var(--space-4) var(--space-5);
	}

	.panel[hidden] {
		display: none;
	}

	.drives {
		display: grid;
		gap: var(--space-2);
	}

	.drives h3 {
		margin-bottom: 0;
	}

	@media (max-width: 480px) {
		/* The words say it; the row keeps its room for them. */
		.row > .btn :global(svg) {
			display: none;
		}
	}
</style>
