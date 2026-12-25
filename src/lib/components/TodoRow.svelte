<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { shortDateLabel } from '#lib/repertoire/dates.ts';
	import type { OpenItem } from '#lib/server/todo.ts';
	import { TODO_KINDS } from '#lib/todo.ts';
	import Icon from './Icon.svelte';

	/** One thing waiting for you, linked to where it's done: on "Zu erledigen" and the organisers' dashboard. */
	let { item, today, showKind = false }: { item: OpenItem; today: string; /** Says what kind it is, where no heading does. */ showKind?: boolean } = $props();

	const group = $derived(TODO_KINDS.find(({ kinds }) => kinds.includes(item.kind)));
	/** The date as a short label; for polls and what's lent it's a deadline. */
	const when = $derived.by(() => {
		if (!item.date) return '';
		const label = shortDateLabel(item.date, today, config.locale);
		return item.kind === 'poll' || item.kind === 'loan' || item.kind === 'instrument' ? t.todo.until(label) : label;
	});
	const kind = $derived(showKind && group && group.key !== 'other' && item.kind !== 'photo' && item.kind !== 'greeting' ? t.todo.kinds[group.key] : '');
	const facts = $derived([kind, item.detail, when].filter(Boolean).join(' · '));
</script>

<a href={item.href} class="row">
	<span class="row-icon"><Icon name={group?.icon ?? 'check'} size={18} /></span>
	<span class="row-body">
		<strong>{#if item.count && item.kind !== 'photo' && item.kind !== 'greeting'}{item.count} {/if}{item.title}</strong>
		{#if facts}<span>{facts}</span>{/if}
	</span>
	<span class="chevron"><Icon name="chevron" size={16} /></span>
</a>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		padding: var(--space-2) var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	.row:hover {
		background: var(--surface-2);
	}

	.row-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: var(--radius-control);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.row-body {
		display: grid;
		flex: 1;
		min-width: 0;
		line-height: 1.35;
	}

	.row-body strong {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.row-body span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.chevron {
		color: var(--text-muted);
	}
</style>
