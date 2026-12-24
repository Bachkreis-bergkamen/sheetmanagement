<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoStrip from '#lib/components/PhotoStrip.svelte';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { PageProps } from './$types';

	/** The orchestra's instruments they have (#296): confirm the handover, ask to keep one longer (#549). */
	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();
	const wishSave = new FormState();
</script>

<section class="ui-card feed" id="leihinstrumente">
	{#if form?.wishMessage}<p class="msg error" role="alert">{form.wishMessage}</p>{/if}
	{#if form?.loanConfirmed}<p class="msg ok" role="status"><Icon name="check" size={16} />{t.lending.receipt.saved}</p>{/if}
	{#if form?.wishSaved}<p class="msg ok" role="status"><Icon name="check" size={16} />{t.lending.wish.sent}</p>{/if}
	<ul class="lent">
		{#each data.lent as loan (loan.id)}
			<li>
				<strong>{loan.name}</strong>
				{#if loan.details.length}<span class="muted small">{loan.details.join(' · ')}</span>{/if}
				<span class="muted small">{[t.lending.since(loan.from), loan.due ? t.loans.dueAt(loan.due) : t.lending.noDue, loan.accessories].filter(Boolean).join(' · ')}</span>
				{#if loan.photos.length}<PhotoStrip photos={loan.photos} />{/if}
				{#if loan.confirmed}
					<span class="muted small">{t.lending.receipt.confirmed(loan.confirmed)}</span>
				{:else}
					<!-- The handover, confirmed once by the borrower (#296). -->
					<form class="receipt" method="POST" action="?/confirmLoan" use:enhance={wishSave.submit()}>
						<input type="hidden" name="loan" value={loan.id} />
						{#if loan.handover}<p>{t.lending.receipt.state(loan.handover)}</p>{/if}
						<p class="muted small">{t.lending.receipt.ask}</p>
						<button class="btn secondary" disabled={wishSave.busy}><Icon name="check" size={16} />{t.lending.receipt.confirm}</button>
					</form>
				{/if}
				{#if loan.wish}<span>{t.lending.wish.waiting(loan.wish)}</span>{/if}
				{#if loan.declined}<span>{[t.lending.wish.refused(loan.declined.due), loan.declined.note].filter(Boolean).join(' ')}</span>{/if}
				{#if loan.wishFrom}
					<details class="longer">
						<summary>{loan.wish || loan.declined ? t.lending.wish.askAgain : t.lending.wish.ask}</summary>
						<form method="POST" action="?/keepLonger" use:enhance={wishSave.submit({ reset: true })}>
							<input type="hidden" name="loan" value={loan.id} />
							<label class="field">
								{t.lending.wish.until}
								<input name="due" type="date" min={loan.wishFrom} required />
							</label>
							<label class="field">
								{t.lending.wish.note}
								<input name="wishNote" maxlength="300" />
							</label>
							<button class="btn secondary" disabled={wishSave.busy}>{t.lending.wish.send}</button>
						</form>
					</details>
				{/if}
			</li>
		{/each}
	</ul>
</section>
