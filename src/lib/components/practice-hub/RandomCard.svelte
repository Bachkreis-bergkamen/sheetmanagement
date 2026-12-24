<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { randomStart } from '#lib/practice/random-address.ts';
	import Icon from '../Icon.svelte';

	/** The way into the random mode from the Übebereich; `own`: the member has an instrument to draw parts for. */
	let { own }: { own: boolean } = $props();
</script>

<section class="ui-card random" aria-labelledby="zufall-titel">
	<div>
		<h2 id="zufall-titel"><Icon name="dice" size={20} />{t.randomPiece.title}</h2>
		<p class="ui-hint">{t.randomPiece.lead}</p>
	</div>
	<div class="go">
		<a class="btn secondary" href={randomStart()}>{t.randomPiece.start}</a>
		{#if own}<a class="btn ghost" href={randomStart(true)}>{t.randomPiece.startAll}</a>{/if}
	</div>
</section>

<style>
	.random {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3) var(--space-5);
		padding: var(--space-5);
	}

	.random > div:first-child {
		flex: 1 1 18rem;
	}

	h2 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-lg);
	}

	h2 :global(svg) {
		color: var(--accent);
	}

	.go {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	@media (max-width: 480px) {
		.random {
			padding: var(--space-4);
		}

		.go,
		.go .btn {
			width: 100%;
		}
	}
</style>
