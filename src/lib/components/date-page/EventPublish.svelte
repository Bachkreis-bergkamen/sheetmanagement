<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import Section from './Section.svelte';
	import type { FormResult, Program } from './types.ts';

	/** The concert in the public feed the orchestra's website reads (#197): a switch, saved at once, and what the website shows with it. */
	let { program, ahead, result: form, children }: { program: Program; /** A concert still to come: members can invite to it. */ ahead: boolean; result: FormResult; /** Below it: the mail to those who asked for one. */ children?: Snippet } = $props();

	const publishSave = new FormState();
	const detailsSave = new FormState();

	/** The field a list of gaps links to (?website=textEn, #640): the texts open, the cursor in it. */
	const asked = $derived(page.url.searchParams.get('website'));
	let fields = $state<HTMLFormElement>();
	afterNavigate(({ type }) => {
		const field = asked && type !== 'form' ? fields?.elements.namedItem(asked) : null;
		if (field instanceof HTMLElement) field.focus();
	});
</script>

<Section title={t.concert.publish.title} id="website">
	<form class="publish" method="POST" action="?/publish" use:enhance={publishSave.submit()}>
		<input type="hidden" name="published" value={program.published ? '' : 'on'} />
		<span class="publish-state" class:on={program.published}>
			<Icon name="globe" size={16} />
			{program.published ? t.concert.publish.on : t.concert.publish.off}
		</span>
		<button class="btn small secondary" disabled={publishSave.busy}>{program.published ? t.concert.publish.withdraw : t.concert.publish.publish}</button>
	</form>
	{#if ahead}<p class="ui-hint invite-hint">{program.published ? t.concert.publish.inviteOn : t.concert.publish.inviteOff}</p>{/if}
	{#if program.published && program.publicDetails}
		{@const details = program.publicDetails}
		<!-- What the website shows with it; folded, since most concerts need only the switch. -->
		<details class="ui-disclosure public-details" open={!!(asked || form?.publicDetailsError || form?.publicDetailsSaved)}>
			<summary>{t.concert.publish.details}</summary>
			<form bind:this={fields} method="POST" action="?/publicDetails" use:enhance={detailsSave.submit()}>
				<p class="details-hint">{t.concert.publish.detailsHint}</p>
				<div class="pair">
					<label class="field">
						<span>{t.concert.publish.textDe}</span>
						<textarea name="textDe" lang="de" maxlength="2000">{details.text?.de ?? ''}</textarea>
					</label>
					<label class="field">
						<span>{t.concert.publish.textEn}</span>
						<textarea name="textEn" lang="en" maxlength="2000">{details.text?.en ?? ''}</textarea>
					</label>
				</div>
				<label class="field">
					<span>{t.concert.publish.ticketUrl}</span>
					<input
						type="url"
						name="ticketUrl"
						inputmode="url"
						placeholder="https://"
						value={details.ticketUrl ?? ''}
						aria-invalid={form?.publicDetailsError ? 'true' : undefined}
						aria-describedby={form?.publicDetailsError ? 'ticket-error' : undefined}
					/>
				</label>
				{#if form?.publicDetailsError}<p class="msg error" id="ticket-error" role="alert">{form.publicDetailsError}</p>{/if}
				<div class="pair">
					<label class="field">
						<span>{t.concert.publish.ticketNoteDe}</span>
						<input name="ticketNoteDe" lang="de" maxlength="200" placeholder={t.concert.publish.ticketNotePlaceholder} value={details.ticketNote?.de ?? ''} />
					</label>
					<label class="field">
						<span>{t.concert.publish.ticketNoteEn}</span>
						<input name="ticketNoteEn" lang="en" maxlength="200" value={details.ticketNote?.en ?? ''} />
					</label>
				</div>
				<label class="piece-texts">
					<input type="checkbox" name="pieceTexts" checked={!!details.pieceTexts} />
					<span>{t.concert.publish.pieceTexts}<small>{t.concert.publish.pieceTextsHint}</small></span>
				</label>
				<div class="details-actions">
					<button class="btn secondary small" disabled={detailsSave.busy}>{t.concert.publish.save}</button>
					{#if form?.publicDetailsSaved}<span class="saved-inline" role="status"><Icon name="check" size={16} />{t.concert.publish.saved}</span>{/if}
				</div>
			</form>
		</details>
	{/if}
	{@render children?.()}
</Section>

<style>
	.publish {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		margin: 0 0 var(--space-3);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
	}

	.invite-hint {
		margin: 0 0 var(--space-3);
	}

	.publish-state {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.publish-state.on {
		color: var(--text);
		font-weight: 600;
	}

	.publish-state.on :global(svg) {
		color: var(--ok);
	}

	.public-details {
		margin: 0 0 var(--space-3);
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		font-size: var(--text-sm);
	}

	.public-details form {
		display: grid;
		gap: var(--space-3);
		padding-bottom: var(--space-3);
	}

	.details-hint {
		margin: 0;
		color: var(--text-muted);
	}

	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: var(--space-3);
	}

	.piece-texts {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
	}

	.piece-texts small {
		display: block;
		color: var(--text-muted);
	}

	.details-actions {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.saved-inline {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--ok);
		font-weight: 600;
	}
</style>
