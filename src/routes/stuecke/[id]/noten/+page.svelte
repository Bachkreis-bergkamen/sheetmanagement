<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import PartAssignments from '#lib/components/PartAssignments.svelte';
	import PieceFolder from '#lib/components/PieceFolder.svelte';
	import PieceEditTabs from '#lib/components/piece-page/PieceEditTabs.svelte';
	import ScanList from '#lib/components/ScanList.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';

	/** A piece's sheet music for organisers: its files, what is to scan, who plays which part. */
	let { data, form } = $props();
	const title = $derived(t.pieceFolder.pageTitle(data.piece.title));
</script>

<Title {title} />

<PieceEditTabs piece={data.piece} current="noten" />
<header class="head">
	<h1>{title}</h1>
	<div class="links">
		{#if data.cutsParts}
			<a class="btn ghost small" href="/stuecke/{encodeURIComponent(data.piece.id)}/aus-partitur"><Icon name="parts" size={16} />{t.fromScore.link}</a>
		{/if}
		{#if data.piece.folderUrl}
			<a class="btn ghost small" href={data.piece.folderUrl} target="_blank" rel="noopener noreferrer nofollow"><Icon name="folder" size={16} />{t.piece.folder}</a>
		{/if}
	</div>
</header>

<!-- What is missing first, then the files, then the exceptions of who plays what. -->
<ScanList scans={data.scans} />
{#if data.folder}
	<PieceFolder
		pieceId={data.piece.id}
		tools={data.folder}
		existing={data.existing}
		instruments={data.instruments}
		common={data.common}
		created={data.folderCreated}
		result={form}
		board={data.board}
		canEditBesetzung={data.canEditBesetzung}
	/>
{/if}
<div id="zuteilung"><PartAssignments assignments={data.assignments} result={form} /></div>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-5);
	}

	h1 {
		margin: 0;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	#zuteilung {
		margin-top: var(--space-6);
		scroll-margin-top: calc(var(--header-height) + var(--space-4));
	}
</style>
