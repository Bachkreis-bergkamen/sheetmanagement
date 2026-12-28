<script lang="ts">
	import { askFirst } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import TripForm from '../TripForm.svelte';
	import TripWebsite from '../TripWebsite.svelte';
	import type { ActionData } from '../../../routes/fahrten/[id]/$types';
	import type { TripData } from './types.ts';

	/** For organisers: the trip on the website, its details, and deleting it. `form` is what the last save answered. */
	let { data, form }: { data: TripData; form: ActionData } = $props();
</script>

<div class="edit">
	{#if data.website}<TripWebsite {...data.website} saved={form?.websiteSaved} />{/if}
	<details class="ui-card ui-disclosure" open={!!form?.editError}>
		<summary><Icon name="edit" size={16} />{t.trips.edit.open}</summary>
		<div class="edit-body">
			{#if form?.edited}<p class="msg ok" role="status">{t.trips.edit.saved}</p>{/if}
			<TripForm trip={data.trip} covers={data.covers} orchestras={data.orchestras} action="?/update" submit={t.trips.edit.save} error={form?.editError} />
			<form method="POST" action="?/remove" class="danger" onsubmit={askFirst(t.trips.edit.removeConfirm(data.trip.title))}>
				<button class="btn ghost danger-btn"><Icon name="trash" size={16} />{t.trips.edit.remove}</button>
			</form>
		</div>
	</details>
</div>

<style>
	.edit {
		grid-area: edit;
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}

	.edit :global(> details > summary) {
		color: var(--accent);
	}

	.edit-body {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-2) 0 var(--space-4);
	}

	.danger {
		padding-top: var(--space-4);
		border-top: 1px solid var(--hairline);
	}

	/* Both classes, so it stays red whichever stylesheet loads last. */
	.danger .danger-btn {
		color: var(--danger);
	}
</style>
