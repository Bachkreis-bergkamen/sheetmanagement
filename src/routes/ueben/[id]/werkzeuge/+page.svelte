<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import PracticeTools from '#lib/components/PracticeTools.svelte';
	import Title from '#lib/components/Title.svelte';

	/** The practice tools in a window of their own (#410); the root layout leaves out its bars here. */
	let { data } = $props();
</script>

<Title title={t.practice.viewer.windowTitle(data.piece)} />

<div class="window" class:with-listen={!!data.recording}>
	<header>
		<strong>{data.part}</strong>
		<span>{data.piece}</span>
	</header>
	{#if data.recording}
		<section class="panel listen"><PracticeTools tool="recording" recording={data.recording} title={data.piece} /></section>
	{/if}
	<section class="panel tools"><PracticeTools tool="tools" /></section>
	<p class="hint">{t.practice.viewer.windowHint}</p>
</div>

<style>
	.window {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-3);
	}

	header {
		display: grid;
	}

	header span,
	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.hint {
		margin: 0;
		font-size: var(--text-xs);
	}

	/* In a wide window the Hörbeispiel stays small at the right edge, beside the tools. */
	@media (min-width: 720px) {
		.window.with-listen {
			grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem);
			align-items: start;
		}

		header,
		.hint {
			grid-column: 1 / -1;
		}

		.tools {
			grid-row: 2;
			grid-column: 1;
		}

		.listen {
			grid-row: 2;
			grid-column: 2;
		}
	}

	.panel {
		padding: var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
	}
</style>
