<script lang="ts">
	import { enhance } from '$app/forms';
	import { DATE_INFO_LIMITS, dateInfoLines, type DateInfo } from '#lib/events/date-info.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon, { type IconName } from './Icon.svelte';

	/** "Gut zu wissen" on a date's page (#570): when to be there, what to wear and bring; planners write it here. */
	let { info, canEdit, result }: { info: DateInfo | null; canEdit: boolean; result: { dateInfoError?: string; dateInfoSaved?: boolean } | null | undefined } = $props();

	const saving = new FormState();
	let editing = $state(false);
	const lines = $derived(info ? dateInfoLines(info) : []);
	const ICONS: Record<(typeof lines)[number]['key'], IconName> = { arrive: 'clock', wear: 'user', bring: 'backpack', note: 'note' };
</script>

<section class="date-info" aria-labelledby={lines.length ? 'date-info-title' : undefined} aria-label={lines.length ? undefined : t.dateInfo.title}>
	{#if lines.length}
		<h2 class="ui-label" id="date-info-title">{t.dateInfo.title}</h2>
		<dl class="ui-card">
			{#each lines as line (line.key)}
				<div>
					<dt><Icon name={ICONS[line.key]} size={18} />{line.label}</dt>
					<dd class:strong={line.key === 'arrive'}>{line.text}</dd>
				</div>
			{/each}
		</dl>
	{/if}
	{#if canEdit}
		<details class="ui-card ui-disclosure edit" bind:open={editing}>
			<summary>{lines.length ? t.dateInfo.change : t.dateInfo.add}</summary>
			<form method="POST" action="?/dateInfo" use:enhance={saving.submit({ onSuccess: () => (editing = false) })}>
				<p class="hint">{t.dateInfo.lead}</p>
				<div class="pair">
					<label class="field">{t.dateInfo.arriveField}<input type="time" name="arrive" value={info?.arrive ?? ''} /></label>
					<label class="field">{t.dateInfo.meetField}<input name="meet" maxlength={DATE_INFO_LIMITS.meet} placeholder={t.dateInfo.meetHint} value={info?.meet ?? ''} /></label>
				</div>
				<label class="field">{t.dateInfo.wear}<input name="wear" maxlength={DATE_INFO_LIMITS.wear} placeholder={t.dateInfo.wearHint} value={info?.wear ?? ''} /></label>
				<label class="field">{t.dateInfo.bring}<input name="bring" maxlength={DATE_INFO_LIMITS.bring} placeholder={t.dateInfo.bringHint} value={info?.bring ?? ''} /></label>
				<label class="field">{t.dateInfo.note}<textarea name="note" maxlength={DATE_INFO_LIMITS.note} placeholder={t.dateInfo.noteHint} value={info?.note ?? ''}></textarea></label>
				{#if result?.dateInfoError}<p class="msg error" role="alert">{result.dateInfoError}</p>{/if}
				<button class="btn secondary" disabled={saving.busy}><Icon name="check" size={16} />{t.dateInfo.save}</button>
			</form>
		</details>
		{#if result?.dateInfoSaved && !editing}<p class="saved" role="status"><Icon name="check" size={16} />{t.dateInfo.saved}</p>{/if}
	{/if}
</section>

<style>
	.date-info {
		margin-bottom: var(--space-5);
	}

	.edit {
		margin-top: var(--space-3);
	}

	dl {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: var(--space-4);
	}

	dl > div {
		display: grid;
		grid-template-columns: 8.5rem minmax(0, 1fr);
		gap: var(--space-1) var(--space-3);
	}

	dt {
		display: flex;
		align-items: center;
		align-self: start;
		gap: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
		line-height: 1.5rem;
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	/* The one line people look for on the day. */
	dd.strong {
		font-size: var(--text-lg);
		font-weight: 600;
	}

	@media (max-width: 480px) {
		dl > div {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	form {
		display: grid;
		gap: var(--space-3);
		padding-top: var(--space-2);
	}

	form .btn {
		justify-self: start;
	}

	.pair {
		display: grid;
		grid-template-columns: minmax(7rem, 1fr) minmax(0, 2fr);
		gap: var(--space-3);
	}

	.hint {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.saved {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin: var(--space-2) 0 0;
		color: var(--ok);
		font-size: var(--text-sm);
		font-weight: 600;
	}
</style>
