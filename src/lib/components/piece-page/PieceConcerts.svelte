<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import ConcertRow from '../ConcertRow.svelte';
	import EventRow from '../EventRow.svelte';
	import type { PieceData } from './types.ts';

	/** Where the piece is next, the concerts and the rehearsals that plan it, and where it was. */
	let { data }: { data: PieceData } = $props();
</script>

{#if data.upcoming.length}
	<section class="block">
		<h2 class="ui-label">{t.piece.upcoming}</h2>
		<ul class="ui-list">
			{#each data.upcoming as event (event.id)}
				<li><EventRow {event} /></li>
			{/each}
		</ul>
	</section>
{/if}

{#if data.playedAt.length}
	<section class="block">
		<h2 class="ui-label">{t.piece.playedAt}</h2>
		<ul class="ui-list">
			{#each data.playedAt as concert (concert.id)}
				<li><ConcertRow {concert} /></li>
			{/each}
		</ul>
	</section>
{:else if !data.upcoming.length}
	<p class="ui-placeholder">{data.sheet === 'ok' ? t.piece.playedAtNone : t.piece.playedAtNoSheet}</p>
{/if}

<style>
	.block {
		margin-bottom: var(--space-6);
	}
</style>
