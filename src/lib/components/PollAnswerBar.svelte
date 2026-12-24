<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Icon from './Icon.svelte';

	/** The foot of a poll's answers: a comment and the save button, in thumb reach while the dates scroll. */
	let { comment = '', busy, aboveTabs = false }: { comment?: string; busy: boolean; /** Where phones show the tab bar. */ aboveTabs?: boolean } = $props();
</script>

<div class="answer-bar" class:above-tabs={aboveTabs}>
	<label class="field comment">
		{t.polls.comment}
		<input name="comment" value={comment} maxlength="300" autocomplete="off" />
	</label>
	<button class="btn" disabled={busy}><Icon name="check" size={16} />{t.polls.save}</button>
</div>

<style>
	.answer-bar {
		position: sticky;
		bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3);
		margin-bottom: var(--space-6);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-l);
		background: color-mix(in oklab, var(--surface) 92%, transparent);
		backdrop-filter: blur(8px);
		box-shadow: var(--shadow-raised);
	}

	.comment {
		flex: 1;
		min-width: 200px;
	}

	@media (max-width: 720px) {
		.above-tabs {
			bottom: calc(var(--tabbar-height) + var(--space-2) + env(safe-area-inset-bottom));
		}
	}

	@media (max-width: 560px) {
		.answer-bar .btn {
			flex: 1;
		}
	}
</style>
