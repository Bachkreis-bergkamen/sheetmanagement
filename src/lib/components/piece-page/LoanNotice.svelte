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
		{#if canManage}<a href="/leihmaterial"><strong>{t.loans.onPiece}</strong></a>{:else}<strong>{t.loans.onPiece}</strong>{/if}
		{[canManage && loan.from && t.loans.from(loan.from), loan.dueAt && t.loans.dueAt(loan.dueAt)].filter(Boolean).join(', ')}
		{#if loan.days !== undefined && loan.state !== 'open'}· {t.loans.due(loan.days)}{/if}
		· {t.loans.onPieceHint}
	</p>
</div>

<style>
	/* One line; coloured only once the music has to go back soon. */
	.loan {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		margin: 0 var(--space-1) var(--space-5);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.loan.overdue,
	.loan.due-soon {
		margin-inline: 0;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-m);
		color: var(--text);
	}

	.loan.overdue {
		background: color-mix(in oklab, var(--danger) 12%, transparent);
	}

	.loan.due-soon {
		background: color-mix(in oklab, var(--warn) 14%, transparent);
	}

	.loan :global(svg) {
		flex: none;
		align-self: start;
		margin-top: 0.15em;
	}

	.loan p {
		margin: 0;
	}

	.loan strong {
		color: var(--text);
	}

	.loan a {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
