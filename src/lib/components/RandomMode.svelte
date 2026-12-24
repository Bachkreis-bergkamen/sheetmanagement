<script lang="ts">
	import { goto } from '$app/navigation';
	import * as t from '#lib/i18n/texts.ts';
	import { randomStart } from '#lib/practice/random-address.ts';
	import Icon from './Icon.svelte';
	import Segmented from './Segmented.svelte';

	/** The random mode's line above the music in the practice viewer: that it's on, and which parts it draws from. */
	let { random }: { random: { all: boolean; canChoose: boolean } } = $props();
</script>

<div class="random">
	<strong><Icon name="dice" size={18} />{t.randomPiece.title}</strong>
	{#if random.canChoose}
		<Segmented
			label={t.randomPiece.scope}
			options={[
				{ value: 'mine', label: t.randomPiece.mine },
				{ value: 'all', label: t.randomPiece.all }
			]}
			value={random.all ? 'all' : 'mine'}
			onchange={(scope) => void goto(randomStart(scope === 'all'))}
		/>
	{/if}
</div>

<style>
	.random {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
	}

	strong {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--accent);
	}
</style>
