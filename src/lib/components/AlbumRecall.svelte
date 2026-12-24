<script lang="ts">
	import { slide } from 'svelte/transition';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from './Icon.svelte';

	/** "Wie war's?" (#617): after a concert or trip, the way to its album for photos and an impression. */
	interface Props {
		recall: { title: string; href: string; photos: { id: string; caption?: string }[] };
		ondismiss: () => void;
	}
	let { recall, ondismiss }: Props = $props();
</script>

<section class="ui-card recall" aria-labelledby="recall-title" transition:slide={{ duration: 220 }}>
	<div class="head">
		<h2 id="recall-title">{t.home.recall.title}</h2>
		<button class="dismiss" onclick={ondismiss} aria-label={t.home.recall.dismiss} title={t.home.recall.dismiss}><Icon name="x" size={18} /></button>
	</div>
	<p>{t.home.recall.lead(recall.title)}</p>
	{#if recall.photos.length}
		<a class="photos" href={recall.href} aria-label={t.home.recall.album(recall.title)}>
			{#each recall.photos as photo (photo.id)}<img src="/api/fotos/{photo.id}/klein" alt={photo.caption ?? ''} loading="lazy" decoding="async" />{/each}
		</a>
	{/if}
	<div class="actions">
		<a class="btn" href="{recall.href}#hochladen"><Icon name="camera" size={18} />{t.album.add}</a>
		<a class="btn ghost" href="{recall.href}#eindruecke">{t.home.recall.write}</a>
	</div>
</section>

<style>
	.recall {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		/* The button's own padding lines its cross up with the card's edge. */
		margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) 0;
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--text-muted);
		overflow-wrap: anywhere;
	}

	.dismiss {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--tap);
		height: var(--tap);
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}

	.dismiss:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.photos {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-2);
		border-radius: var(--radius-control);
	}

	.photos img {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		object-fit: cover;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
