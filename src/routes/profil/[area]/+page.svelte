<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';
	import type { Area } from '#lib/profile/areas.ts';
	import About from './About.svelte';
	import Duties from './Duties.svelte';
	import Loans from './Loans.svelte';
	import Look from './Look.svelte';
	import MyData from './MyData.svelte';
	import Photos from './Photos.svelte';
	import Reminders from './Reminders.svelte';
	import SignIn from './SignIn.svelte';

	/** One area of the profile (#625), opened from its row there. */
	let { data, form } = $props();

	const sections = t.profileAreas.sections;
	const HEADS: Record<Area, { title: string; lead?: string }> = {
		angaben: { title: sections.about, lead: sections.aboutLead },
		dienste: { title: t.duties.mineTitle, lead: t.duties.mineLead },
		leihinstrumente: { title: t.lending.mine, lead: t.lending.mineLead },
		fotos: { title: t.photos.title, lead: t.photos.leadSelf },
		hinweise: { title: sections.notify, lead: sections.notifyLead },
		ansicht: { title: sections.look, lead: sections.lookLead },
		daten: { title: t.myData.title },
		anmeldung: { title: sections.signIn, lead: sections.signInLead }
	};
	const head = $derived(HEADS[data.area]);
</script>

<Title title={head.title} />
<a class="back" href="/profil"><Icon name="back" size={18} />{t.profile.title}</a>
<PageHeader {...head} />

<div class="area">
	{#if data.area === 'angaben'}
		<About {data} {form} />
	{:else if data.area === 'dienste'}
		<Duties {data} />
	{:else if data.area === 'leihinstrumente'}
		<Loans {data} {form} />
	{:else if data.area === 'fotos'}
		<Photos {data} {form} />
	{:else if data.area === 'hinweise'}
		<Reminders {data} {form} />
	{:else if data.area === 'ansicht'}
		<Look />
	{:else if data.area === 'daten'}
		<MyData />
	{:else}
		<SignIn {data} {form} />
	{/if}
</div>

<style>
	.area {
		display: grid;
		gap: var(--space-4);
		max-width: 640px;
	}

	/* The areas' cards share these. */
	.area :global(section.ui-card) {
		scroll-margin-top: calc(60px + var(--space-4));
	}

	.area :global(.receipt) {
		display: grid;
		gap: var(--space-2);
		justify-items: start;
		margin: var(--space-2) 0;
	}

	.area :global(.lent) {
		display: grid;
		gap: var(--space-3);
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}

	.area :global(.lent li) {
		display: grid;
		gap: 2px;
	}

	.area :global(.longer summary) {
		display: inline-flex;
		align-items: center;
		min-height: 32px;
		color: var(--accent);
		font-weight: 600;
		cursor: pointer;
	}

	.area :global(.longer form) {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}

	.area :global(.feed) {
		display: grid;
		gap: var(--space-3);
	}

	.area :global(.feed-actions) {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.area :global(.password-form) {
		display: grid;
		gap: var(--space-3);
		max-width: 420px;
	}

	.area :global(.feed-url) {
		width: 100%;
		padding: 8px var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-control);
		background: var(--bg);
		color: var(--text-muted);
		font: inherit;
		font-size: var(--text-xs);
	}

	.area :global(.apps) {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.area :global(.apps li) {
		display: flex;
		gap: var(--space-3);
		align-items: center;
		justify-content: space-between;
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--border);
	}

	.area :global(.apps li:last-child) {
		border-bottom: 0;
	}

	.area :global(.apps span) {
		display: grid;
		min-width: 0;
	}

	.area :global(.card) {
		display: grid;
		gap: var(--space-5);
	}

	.area :global(.roles) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		overflow-wrap: anywhere;
	}

	.area :global(.muted) {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.area :global(.muted.small) {
		flex-basis: 100%;
		font-size: var(--text-xs);
	}

	.area :global(.tag) {
		padding: 0 var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-2xs);
		font-weight: 600;
	}

	.area :global(.actions) {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.area :global(.choices) {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.area :global(.saved) {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--ok);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.area :global(.apps strong),
	.area :global(.apps small) {
		overflow-wrap: anywhere;
	}

	.area :global(.feed h2) {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-size: var(--text-lg);
	}
</style>
