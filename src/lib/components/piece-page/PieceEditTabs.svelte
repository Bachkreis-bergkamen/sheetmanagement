<script lang="ts">
	import { page } from '$app/state';
	import * as t from '#lib/i18n/texts.ts';
	import Crumbs from '../Crumbs.svelte';
	import Icon from '../Icon.svelte';

	/**
	 * The top of the organisers' pages of a piece: the way back to it, and its three jobs as
	 * tabs (details, sheet music, printing), each only for those who may open it.
	 */
	let { piece, current }: { piece: { id: string; title: string }; current: 'bearbeiten' | 'noten' | 'stimmensatz' } = $props();

	const base = $derived(`/stuecke/${encodeURIComponent(piece.id)}`);
	const edits = $derived((page.data.rights as string[] | undefined)?.includes('stuecke.bearbeiten') ?? false);
	const tabs = $derived([
		...(edits ? [{ key: 'bearbeiten', label: t.piece.tabs.details, icon: 'edit' as const }] : []),
		{ key: 'noten', label: t.piece.tabs.music, icon: 'parts' as const },
		...(edits ? [{ key: 'stimmensatz', label: t.piece.tabs.print, icon: 'print' as const }] : [])
	]);
</script>

<Crumbs
	items={[
		{ href: '/stuecke', label: t.pieces.title },
		{ href: base, label: piece.title }
	]}
/>

{#if tabs.length > 1}
	<nav class="tabs no-print" aria-label={t.piece.tabs.label}>
		{#each tabs as tab (tab.key)}
			<a href="{base}/{tab.key}" class:active={tab.key === current} aria-current={tab.key === current ? 'page' : undefined}>
				<Icon name={tab.icon} size={16} />{tab.label}
			</a>
		{/each}
	</nav>
{/if}

<style>
	/* The same segmented track as the settings' sections. */
	.tabs {
		display: flex;
		gap: var(--space-1);
		width: fit-content;
		max-width: 100%;
		margin-bottom: var(--space-5);
		padding: 3px;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
	}

	a {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: 40px;
		padding: 0 var(--space-4);
		border-radius: var(--radius-pill);
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 600;
		white-space: nowrap;
		transition:
			background var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	a:hover {
		color: var(--text);
	}

	a.active {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow);
	}

	@media (max-width: 480px) {
		.tabs {
			width: 100%;
		}

		a {
			flex: 1 1 auto;
			gap: var(--space-1);
			padding: 0 var(--space-2);
		}
	}
</style>
