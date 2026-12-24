<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';

	/** Photos of a lent instrument (#296) in a row that wraps, each with its day and note; a tap opens it large. */
	type Photo = { id: string; day: string; note?: string };
	interface Props {
		photos: Photo[];
		/** What can be done with one, e.g. removing it. */
		action?: Snippet<[Photo]>;
	}
	let { photos, action }: Props = $props();
</script>

<ul>
	{#each photos as photo (photo.id)}
		<li>
			<a href="/api/leihinstrumente/{photo.id}/gross" target="_blank" rel="noopener">
				<img src="/api/leihinstrumente/{photo.id}/klein" alt={photo.note ?? t.lending.photos.alt(photo.day)} loading="lazy" decoding="async" />
			</a>
			<div class="about">
				<span><span class="day">{photo.day}</span>{#if photo.note}<br />{photo.note}{/if}</span>
				{@render action?.(photo)}
			</div>
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(45%, 150px), 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		align-content: start;
		gap: var(--space-1);
		min-width: 0;
	}

	a {
		display: block;
		border-radius: var(--radius-control);
	}

	img {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		object-fit: cover;
	}

	.about {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: var(--space-1);
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}

	.about > span {
		min-width: 0;
	}

	.day {
		color: var(--text-muted);
	}
</style>
