<script lang="ts">
	import { page } from '$app/state';
	import * as t from '#lib/i18n/texts.ts';
	import { randomStart } from '#lib/practice/random-address.ts';
	import Icon from './Icon.svelte';

	/** Starts the random mode; only where the practice viewer opens, for signed-in members. */
	const shown = $derived(page.data.auth === 'on' && !!page.data.user);
</script>

{#if shown}
	<a class="btn secondary small" href={randomStart()}><Icon name="dice" size={16} />{t.randomPiece.start}</a>
{/if}
