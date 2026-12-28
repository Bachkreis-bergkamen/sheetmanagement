<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import TripLink from './TripLink.svelte';
	import type { TripData } from './types.ts';

	/** What there is to open: the photos, the plan, one's lists, and for those who organise, everyone's. Nothing when there's nothing. */
	let { data }: { data: TripData } = $props();
	const o = t.trips.organising;
	const base = $derived(`/fahrten/${data.trip.id}`);
	const child = (fuer: string | null) => (fuer ? `?fuer=${fuer}` : '');
	const share = (done: number, of: number) => (of ? done / of : null);
	// The packing list for each person coming along; those who only organise open it without progress.
	const packing = $derived(data.arranged.length ? data.arranged : [{ fuer: null, name: '', packing: { packed: 0, of: data.packingItems } }]);
	// Everyone's lists together.
	const everyone = $derived((data.listProgress ?? []).reduce((sum, one) => ({ filled: sum.filled + one.filled, of: sum.of + one.of }), { filled: 0, of: 0 }));
	const evaluation = $derived(!everyone.of ? t.trips.lists.evaluateLead : everyone.filled < everyone.of ? t.trips.lists.progress(everyone.filled, everyone.of) : t.trips.lists.overview.complete);
</script>

{#if data.inside || data.myLists.length || data.listProgress?.length || data.album}
	<ul class="ui-list">
		{#if data.album}
			<!-- Photos and impressions (#66). -->
			<TripLink href={data.album.href} icon="camera" title={t.albumLink.title} text={t.albumLink.summary(data.album.photos, data.album.videos, data.album.comments)} />
		{/if}
		<!-- A plan goes by the trip's days, which nobody knows for some old trips. -->
		{#if data.inside && !data.trip.known}
			<TripLink href="{base}/plan" icon="calendar" title={t.trips.plan} text={t.trips.planLead} />
		{/if}
		{#if data.packingItems || data.organises}
			{#each packing as one (one.fuer)}
				{@const { packed, of } = one.packing}
				{@const known = data.arranged.length > 0 && of > 0}
				<TripLink
					href="{base}/packliste{child(one.fuer)}"
					icon="backpack"
					title={one.fuer ? o.packing.forChild(one.name) : o.packing.title}
					text={known ? o.packing.progress(packed, of) : o.packing.linkLead(of)}
					done={known ? share(packed, of) : null}
					todo={known && packed < of}
				/>
			{/each}
		{/if}
		{#if data.organising}
			{@const { placed, stays, going, vehicles, costs } = data.organising}
			<TripLink href="{base}/unterkunft" icon="bed" title={o.stays.title} text={o.stays.linkLead(placed, stays ? going : 0)} />
			<TripLink href="{base}/transport" icon="bus" title={o.transport.title} text={o.transport.linkLead(vehicles)} />
			{#if costs}
				<TripLink href="{base}/kosten" icon="coins" title={o.costs.title} text={o.costs.linkLead(costs.unpaid, costs.payers)} todo={costs.unpaid > 0} />
			{/if}
		{/if}
		{#each data.myLists as { fuer, name, filled, of } (fuer)}
			<TripLink
				href="{base}/listen{child(fuer)}"
				icon="list"
				title={fuer ? t.trips.lists.titleFor(name) : t.trips.lists.yours}
				text={t.trips.lists.progress(filled, of)}
				done={share(filled, of)}
				todo={filled < of}
			/>
		{/each}
		{#if data.listProgress?.length}
			<TripLink href="{base}/auswertung" icon="table" title={t.trips.lists.evaluate} text={evaluation} done={share(everyone.filled, everyone.of)} />
		{/if}
	</ul>
{/if}
