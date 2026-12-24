<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';

	/** The window for splitting or merging: open as long as it is on the page. */
	let {
		title,
		action,
		problem,
		children,
		onconfirm,
		oncancel,
		onclose
	}: {
		title: string;
		/** What the main button says. */
		action: string;
		/** What is missing before it can start. */
		problem: string;
		children: Snippet;
		onconfirm: () => void;
		/** Escape, before it closes the window. */
		oncancel?: (event: Event) => void;
		onclose: () => void;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	const titleId = $props.id();

	/** Closes the window as the person would, so the focus goes back to where it was. */
	export function close() {
		dialog?.close();
	}
</script>

<dialog bind:this={dialog} class="job" aria-labelledby={titleId} {oncancel} {onclose} {@attach (node) => node.showModal()}>
	<h2 id={titleId}>{title}</h2>
	{@render children()}
	{#if problem}<p class="msg error" role="alert">{problem}</p>{/if}
	<div class="actions">
		<button class="btn primary" type="button" onclick={onconfirm}>{action}</button>
		<button class="btn ghost" type="button" onclick={close}>{t.pieceFolder.board.cancel}</button>
	</div>
</dialog>

<style>
	.job {
		width: min(46rem, calc(100vw - 2rem));
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		padding: var(--space-4);
		color: inherit;
		background: var(--surface, Canvas);
	}
	.job[open] {
		display: grid;
		gap: var(--space-3);
	}
	h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.job :global(.check) {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	/* Easier to hit than the small buttons elsewhere. */
	.job :global(.btn.small) {
		min-height: 2.75rem;
		padding-inline: 0.75rem;
		font-size: 0.9em;
	}
</style>
