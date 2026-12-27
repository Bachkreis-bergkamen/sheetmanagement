<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import type { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from './Icon.svelte';

	/** The foot of a long editor: saving stays in reach while the list above it scrolls. */
	let {
		action,
		saving,
		cancelUrl,
		note,
		children
	}: {
		/** The form action, for a page with several. */
		action?: string;
		saving: FormState;
		cancelUrl: string;
		/** What's worth knowing before saving, e.g. how long the programme is. */
		note?: Snippet;
		/** The hidden fields. */
		children: Snippet;
	} = $props();
</script>

<form class="save-bar" method="POST" {action} use:enhance={saving.submit()}>
	{@render children()}
	{#if note}<p aria-live="polite">{@render note()}</p>{/if}
	<a href={cancelUrl}>{t.editor.cancel}</a>
	<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{t.editor.save}</button>
</form>

<style>
	.save-bar {
		position: sticky;
		bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
		z-index: 4;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2) var(--space-4);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-l);
		background: color-mix(in oklab, var(--surface) 92%, transparent);
		backdrop-filter: blur(8px);
		box-shadow: var(--shadow-raised);
	}

	p {
		display: flex;
		flex: 1 1 5rem;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	a {
		color: var(--text-muted);
		font-weight: 500;
	}

	@media (max-width: 480px) {
		/* A line of its own, rather than a narrow column beside the buttons. */
		p {
			flex-basis: 100%;
		}

		.save-bar {
			padding-block: var(--space-2);
		}
	}

	@media (max-width: 720px) {
		.save-bar {
			bottom: calc(var(--tabbar-height) + var(--space-2) + env(safe-area-inset-bottom));
		}
	}
</style>
