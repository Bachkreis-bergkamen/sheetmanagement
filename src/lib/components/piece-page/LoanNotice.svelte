<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import type { PieceData } from './types.ts';

	/** Rented music: whose it is and when it goes back, before anyone writes in it. */
	let { loan, canManage }: { loan: PieceData['loans'][number]; canManage: boolean } = $props();
</script>

<div class="loan {loan.state}" role="note">
	<Icon name={loan.state === 'overdue' ? 'alert' : 'loan'} size={18} />
	<p>
		<strong>{t.loans.onPiece}</strong>
		{[loan.from && t.loans.from(loan.from), loan.dueAt && t.loans.dueAt(loan.dueAt)].filter(Boolean).join(', ')}
		{#if loan.days !== undefined && loan.state !== 'open'}· {t.loans.due(loan.days)}{/if}
		<span class="loan-hint">{t.loans.onPieceHint}</span>
	</p>
	{#if canManage}<a href="/leihmaterial">{t.loans.manage}</a>{/if}
</div>

<style>
	/* The icon beside the first line; the text and the link share one left edge. */
	.loan {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: start;
		gap: var(--space-1) var(--space-3);
		margin-bottom: var(--space-5);
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-m);
		background: var(--accent-soft);
	}

	.loan.overdue {
		background: color-mix(in oklab, var(--danger) 12%, transparent);
	}

	.loan.due-soon {
		background: color-mix(in oklab, var(--warn) 14%, transparent);
	}

	.loan :global(svg) {
		margin-top: 0.15em;
	}

	.loan p {
		margin: 0;
	}

	.loan a {
		grid-column: 2;
		justify-self: start;
	}

	.loan-hint {
		display: block;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.loan a {
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}
</style>
