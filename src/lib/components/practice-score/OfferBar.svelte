<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { Pen } from '#lib/practice/pen.svelte.ts';
	import type { SectionOffers } from '#lib/practice/section-offers.svelte.ts';
	import Icon from '../Icon.svelte';

	/**
	 * An offer of marks from the member's section (PracticeScore): above the page like the rest,
	 * never over it. Shown, the offered marks lie dashed on the page, to be taken over one by one.
	 */
	let {
		section,
		pen,
		onPage
	}: {
		section: SectionOffers;
		pen: Pen;
		/** How many offered marks are on the pages shown. */
		onPage: number;
	} = $props();

	function review() {
		if (section.reviewing) section.reviewing = false;
		else {
			pen.stop();
			section.reviewing = true;
		}
	}
</script>

{#if section.offer}
	<div class="bar offer" role="region" aria-label={t.practice.marks.title}>
		<p>
			<Icon name="users" size={15} />{t.practice.share.offered(section.offer.from, section.count + section.picked)}
			{#if section.reviewing}<span class="muted">{t.practice.share.pick} {t.practice.share.onPage(onPage)}</span>{/if}
		</p>
		<div class="group">
			<button type="button" class="tool text" class:on={section.reviewing} aria-pressed={section.reviewing} onclick={review}>
				{section.reviewing ? t.practice.share.hide : t.practice.share.show}
			</button>
			<button type="button" class="tool text" onclick={() => section.answer('all')}>{t.practice.share.takeAll}</button>
			{#if section.picked}
				<button type="button" class="tool text" onclick={() => section.answer('some')}>{t.practice.share.done}</button>
			{:else}
				<button type="button" class="tool text" onclick={() => section.answer('declined')}>{t.practice.share.decline}</button>
			{/if}
		</div>
	</div>
{/if}

<style>
	.offer {
		padding: var(--space-2);
		border: 1px solid var(--accent);
		border-radius: var(--radius-m);
		background: var(--accent-soft);
	}

	.offer p {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		margin: 0;
		font-size: var(--text-sm);
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	@media (max-width: 560px) {
		/* The icon beside the sentence, not on a row of its own. */
		.offer p {
			flex-wrap: nowrap;
			align-items: flex-start;
		}
	}
</style>
