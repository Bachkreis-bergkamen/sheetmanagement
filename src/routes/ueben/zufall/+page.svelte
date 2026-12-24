<script lang="ts">
	import Nothing from '#lib/components/Nothing.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { randomStart } from '#lib/practice/random-address.ts';

	/** Only seen when there is no part to play: otherwise the mode opens one straight away. */
	let { data } = $props();
</script>

<Title title={t.randomPiece.title} />
<PageHeader title={t.randomPiece.title} />
<Nothing text={data.all ? t.randomPiece.nothingAtAll : t.randomPiece.nothing}>
	{#if !data.all}<a class="btn" href={randomStart(true)}>{t.randomPiece.playAll}</a>{/if}
	<a class="btn secondary" href="/stuecke">{t.randomPiece.toArchive}</a>
</Nothing>
