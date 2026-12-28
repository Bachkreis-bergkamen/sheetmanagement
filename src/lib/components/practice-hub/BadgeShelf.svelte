<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import { badgeProgress, type Badge, type BadgeGroup } from '#lib/practice/drills/badges.ts';
	import type { ProfileId } from '#lib/practice/drills/instruments.ts';
	import { DAILY_GOAL_MINUTES, history, streak, type DrillData } from '#lib/practice/drills/progress.ts';
	import { badgeName } from '#lib/practice/hub/hub.ts';
	import * as t from '#lib/i18n/texts.ts';
	import BadgeMedal from '../BadgeMedal.svelte';
	import PracticeHistory from '../PracticeHistory.svelte';
	import Meter from './Meter.svelte';

	/** The last two weeks, then the badges (#300) this instrument offers: those earned with their day, the others folded, with how far it is. */
	let { badges, drills, instrument, fresh }: { badges: Badge[]; drills: DrillData; instrument: ProfileId; /** Just earned. */ fresh: Badge[] } = $props();

	const bx = t.drills.badges;
	const BADGE_GROUPS: BadgeGroup[] = ['read', 'hear', 'play', 'steady'];
	const lastDays = $derived(history(drills.days));
	const earned = $derived(badges.filter((badge) => drills.badges?.[badge.id]));
	const dateOf = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(config.locale, { day: 'numeric', month: 'short' });
</script>

{#snippet item(badge: Badge)}
	{@const day = drills.badges?.[badge.id]}
	{@const have = day ? badge.need : badgeProgress(badge, drills, instrument, streak(drills.days))}
	<li class="badge" class:earned={!!day} class:fresh={fresh.includes(badge)}>
		<BadgeMedal {badge} earned={!!day} progress={have} fresh={fresh.includes(badge)} size={52} />
		<span class="badge-text">
			<strong>{badgeName(badge)}</strong>
			<span class="hint">{day ? bx.since(dateOf(day)) : bx.progress(have, badge.need)}</span>
			{#if !day}<Meter share={have / badge.need} />{/if}
		</span>
	</li>
{/snippet}

<div class="badges">
	{#if lastDays.some((day) => day.answers > 0)}<PracticeHistory days={lastDays} goal={DAILY_GOAL_MINUTES} />{/if}
	<h3 class="title">{bx.title} <span class="badge-count">{bx.count(earned.length, badges.length)}</span></h3>
	<p class="hint">{bx.lead}</p>
	{#if earned.length}<ul class="badge-list">{#each earned as badge (badge.id)}{@render item(badge)}{/each}</ul>{/if}
	{#if earned.length < badges.length}
		<details class="ui-disclosure">
			<summary>{bx.open(badges.length - earned.length)}</summary>
			{#each BADGE_GROUPS as group (group)}
				{@const list = badges.filter((badge) => badge.group === group && !drills.badges?.[badge.id])}
				{#if list.length}
					<h4>{bx.groups[group]}</h4>
					<ul class="badge-list">{#each list as badge (badge.id)}{@render item(badge)}{/each}</ul>
				{/if}
			{/each}
		</details>
	{/if}
</div>

<style>
	.badges {
		padding-top: var(--space-4);
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.title {
		display: flex;
		align-items: baseline;
		margin-top: var(--space-4);
		font-size: var(--text-lg);
	}

	.badge-count {
		margin-left: auto;
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}

	.badges h4 {
		margin-top: var(--space-3);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.badge-list {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
		gap: var(--space-2);
		margin-top: var(--space-2);
		padding: 0;
		list-style: none;
	}

	.badge {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
	}

	.badge-text {
		display: grid;
		flex: 1;
		gap: 2px;
		min-width: 0;
		font-size: var(--text-sm);
	}

	.badge-text .hint {
		font-size: var(--text-2xs);
	}

	.badge-text :global(.meter) {
		margin-top: var(--space-1);
	}

	.badge.earned {
		border-color: color-mix(in oklab, var(--ok) 45%, var(--hairline));
		background: color-mix(in oklab, var(--ok) 5%, var(--surface));
	}

	.badge:not(.earned) strong {
		color: var(--text-muted);
		font-weight: 500;
	}

	.badge.fresh {
		box-shadow: 0 0 0 2px var(--ok);
	}

	@media (prefers-reduced-motion: no-preference) {
		.badge.earned:hover :global(.medal) {
			transform: rotate(-6deg) scale(1.06);
		}

		.badge :global(.medal) {
			transition: transform 0.25s ease;
		}
	}
</style>
