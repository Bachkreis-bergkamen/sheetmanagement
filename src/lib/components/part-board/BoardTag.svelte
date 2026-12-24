<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A small label on the Stimmen board: what is special about a row or a file. */
	let { tone, children }: { tone?: 'missing' | 'warn'; children: Snippet } = $props();
</script>

<span class="tag {tone}">{@render children()}</span>

<style>
	.tag {
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		font-size: var(--text-2xs);
		font-weight: 600;
		color: var(--text-muted);
		background: color-mix(in oklab, var(--text-muted) 12%, transparent);
	}
	/* Small text on a tint: mixed toward the text colour so it keeps its contrast in both themes. */
	.tag.missing {
		color: color-mix(in oklab, var(--danger) 70%, var(--text));
		background: color-mix(in oklab, var(--danger) 12%, transparent);
	}
	.tag.warn {
		color: color-mix(in oklab, var(--warn) 60%, var(--text));
		background: color-mix(in oklab, var(--warn) 14%, transparent);
	}
</style>
