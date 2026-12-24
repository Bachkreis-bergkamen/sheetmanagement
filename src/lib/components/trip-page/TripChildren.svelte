<script lang="ts">
	import { enhance } from '$app/forms';
	import { config } from '#lib/config/index.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { formatWeekday } from '#lib/trips/trips.ts';
	import Icon from '../Icon.svelte';
	import TripPersonRow from './TripPersonRow.svelte';
	import type { TripData } from './types.ts';

	/** A parent's children (#299): confirm or withdraw their sign-up. */
	let { children }: { children: TripData['children'] } = $props();
	const saving = new FormState();
</script>

<section class="ui-card section">
	<h2>{t.trips.parent.title}</h2>
	<p class="muted">{t.trips.parent.lead}</p>
	<ul class="people">
		{#each children as child (child.email)}
			{#if child.status === 'angemeldet' || child.status === 'warteliste'}
				<TripPersonRow name={child.name}>
					<span class="muted">{t.trips.parent.status[child.status]} · {child.confirmedAt ? t.trips.parent.confirmed(formatWeekday(child.confirmedAt, config.locale)) : t.trips.parent.waiting}</span>
					{#snippet actions()}
						{#if !child.confirmedAt}
							<form method="POST" action="?/confirmChild" use:enhance={saving.submit()}>
								<input type="hidden" name="child" value={child.email} />
								<button class="btn small" disabled={saving.busy}><Icon name="check" size={14} />{t.trips.parent.confirm}</button>
							</form>
						{/if}
						<form method="POST" action="?/withdrawChild" use:enhance={saving.submit()}>
							<input type="hidden" name="child" value={child.email} />
							<button class="btn small ghost" disabled={saving.busy}>{t.trips.parent.withdraw}</button>
						</form>
					{/snippet}
				</TripPersonRow>
			{:else}
				<TripPersonRow name={child.name}><span class="muted">{t.trips.parent.notSignedUp}</span></TripPersonRow>
			{/if}
		{/each}
	</ul>
</section>

<style>
	.section {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
	}

	h2 {
		font-size: var(--text-lg);
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.people {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (max-width: 480px) {
		.section {
			padding: var(--space-4);
		}
	}
</style>
