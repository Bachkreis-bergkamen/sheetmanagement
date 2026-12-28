<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { TripData } from './types.ts';

	/** How a past trip was, like a page of a travel diary: what's written about it, and the first of our photos. Shown when there is either. */
	let { data }: { data: TripData } = $props();
	const photos = $derived(data.album ? data.trip.photos : []);
</script>

<section class="ui-card" aria-labelledby="story-title">
	<h2 id="story-title">{t.trips.diary.story}</h2>
	{#if data.trip.note}<p class="text">{data.trip.note}</p>{/if}
	{#if photos.length && data.album}
		<ul>
			{#each photos as photo (photo.id)}
				<li>
					<a href={data.album.href}><img src="/api/fotos/{photo.id}/klein" alt={photo.caption || t.trips.picture.ours()} loading="lazy" decoding="async" /></a>
				</li>
			{/each}
		</ul>
		<a class="all" href={data.album.href}>{t.trips.diary.allPhotos}</a>
	{/if}
</section>

<style>
	section {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
	}

	h2 {
		font-size: var(--text-xl);
	}

	.text {
		max-width: 65ch;
		line-height: 1.65;
		white-space: pre-line;
		overflow-wrap: break-word;
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(45%, 160px), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li a {
		display: block;
		border-radius: var(--radius-control);
	}

	img {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		object-fit: cover;
	}

	.all {
		justify-self: start;
		color: var(--accent);
		font-weight: 600;
	}
</style>
