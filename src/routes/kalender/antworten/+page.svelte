<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import Nothing from '#lib/components/Nothing.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { actionPath, dropQueuedAnswer } from '#lib/offline/answers.svelte.ts';
	import { answerField, datesWithin, wasField } from '#lib/signups/answer-many.ts';
	import { ANSWERS, type Answer } from '#lib/signups/signups.ts';
	import { guardUnsaved } from '#lib/unsaved.svelte.ts';

	let { data, form } = $props();
	const saving = new FormState();
	const m = t.signups.many;
	const ICONS = { yes: 'check', maybe: 'minus', no: 'x' } as const;

	/** What the member picked here and hasn't saved yet; the rest is as it stands. */
	let picked = $state<Record<string, Answer>>({});
	const answerOf = (date: (typeof data.dates)[number]) => picked[date.id] ?? date.answer;
	const changed = $derived(data.dates.filter((date) => picked[date.id] && picked[date.id] !== date.answer));
	const open = $derived(data.dates.filter((date) => !answerOf(date)));
	guardUnsaved(() => changed.length > 0 && !saving.busy);

	let from = $state('');
	let to = $state('');
	/** What a shortcut filled in, said next to it until something else happens. */
	let filled = $state<string | null>(null);

	function setAll(dates: typeof data.dates, answer: Answer) {
		for (const date of dates) picked[date.id] = answer;
		filled = m.set(dates.length);
	}

	const submit = saving.submit({
		onSuccess: () => {
			// An answer to one of these given offline earlier must not come after this one (#191).
			const account = (page.data.user as { email?: string } | null | undefined)?.email;
			for (const id of Object.keys(picked)) if (account) dropQueuedAnswer(account, actionPath(`/kalender/${encodeURIComponent(id)}?/answer`, page.url.href));
			picked = {};
			filled = null;
		}
	});
</script>

<Title title={m.title} />
<a class="back" href="/kalender"><Icon name="back" size={16} />{m.back}</a>
<PageHeader title={m.title} lead={m.lead} />

{#if !data.dates.length}
	<Nothing text={m.none} glyphs={['timpani', 'violin', 'voice']} />
{:else}
	<div class="shortcuts">
		{#if open.length}
			<button type="button" class="btn secondary" onclick={() => setAll(open, 'yes')}><Icon name="check" size={16} />{m.allYes}</button>
		{/if}
		<details class="ui-disclosure away">
			<summary>{m.away}</summary>
			<form
				class="days"
				onsubmit={(event) => {
					event.preventDefault();
					setAll(datesWithin(data.dates, from, to), 'no');
				}}
			>
				<label class="field">{m.from}<input type="date" required min={data.dates[0].from} bind:value={from} /></label>
				<label class="field">{m.to}<input type="date" required min={from || data.dates[0].from} bind:value={to} /></label>
				<p class="hint">{m.awayHint}</p>
				<button class="btn ghost">{m.setAway}</button>
			</form>
		</details>
		<p class="filled" role="status">{filled ?? ''}</p>
	</div>

	<form method="POST" use:enhance={submit}>
		<ul class="ui-list">
			{#each data.dates as date (date.id)}
				<li class:changed={!!picked[date.id] && picked[date.id] !== date.answer}>
					<fieldset>
						<legend>
							<strong>{date.title}</strong>
							<span>{date.date.long}{date.date.time ? ` · ${date.date.time}` : ''}{date.place ? ` · ${date.place}` : ''}{date.tentative ? ` · ${t.concerts.tentative}` : ''}</span>
						</legend>
						<input type="hidden" name={wasField(date.id)} value={date.answer ?? ''} />
						<div class="options">
							{#each ANSWERS as option (option)}
								<label class="option {option}">
									<input
										type="radio"
										name={answerField(date.id)}
										value={option}
										checked={answerOf(date) === option}
										onchange={() => {
											picked[date.id] = option;
											filled = null;
										}}
									/>
									<Icon name={ICONS[option]} size={16} />
									<span>{t.signups.answers[option]}</span>
								</label>
							{/each}
						</div>
					</fieldset>
				</li>
			{/each}
		</ul>

		<div class="bar">
			<p role="status">
				{#if form && 'message' in form && form.message}
					<span class="error">{form.message}</span>
				{:else if form && 'saved' in form && !changed.length}
					{form.saved ? m.saved(form.saved) : m.nothing}
				{:else if open.length}
					{m.waiting(open.length)}
				{/if}
			</p>
			<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{m.save(changed.length)}</button>
		</div>
	</form>
{/if}

<style>
	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.shortcuts {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
		margin-bottom: var(--space-4);
	}

	.away {
		width: 100%;
	}

	.days {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
		max-width: 30rem;
		padding-top: var(--space-3);
	}

	.days .hint,
	.days .btn {
		grid-column: 1 / -1;
		justify-self: start;
	}

	.hint {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.filled {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.filled:empty {
		display: none;
	}

	li {
		padding: var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	/* Picked here, not saved yet. */
	li.changed {
		background: color-mix(in oklab, var(--accent) 7%, transparent);
	}

	fieldset {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		display: grid;
		gap: 2px;
		padding: 0 0 var(--space-3);
	}

	legend span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.options {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.25fr);
		gap: var(--space-2);
	}

	.option {
		--tone: var(--ok);
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		min-height: var(--tap);
		padding: var(--space-1);
		border: 1.5px solid color-mix(in oklab, var(--tone) 35%, var(--hairline));
		border-radius: var(--radius-control);
		background: var(--surface);
		font-size: var(--text-sm);
		font-weight: 600;
		line-height: 1.2;
		text-align: center;
		cursor: pointer;
	}

	.option.maybe {
		--tone: var(--warn);
	}

	.option.no {
		--tone: var(--danger);
	}

	.option :global(svg) {
		flex: none;
		color: var(--tone);
	}

	/* Phones: the mark above the words, so each answer keeps to one line. */
	@media (max-width: 480px) {
		.option {
			flex-direction: column;
			min-height: 56px;
		}
	}

	/* The radio itself covers the button, unseen, so a tap and the keyboard reach it. */
	.option input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.option:has(input:checked) {
		border-color: var(--tone);
		background: color-mix(in oklab, var(--tone) 16%, var(--surface));
		color: color-mix(in oklab, var(--tone) 70%, var(--text));
		box-shadow: inset 0 0 0 1px var(--tone);
	}

	.option:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.bar {
		position: sticky;
		bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		margin-top: var(--space-4);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		box-shadow: var(--shadow-raised);
	}

	.bar p {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.error {
		color: var(--danger);
	}

	/* Above the phone's tab bar. */
	@media (max-width: 720px) {
		.bar {
			bottom: calc(var(--tabbar-height) + var(--space-2) + env(safe-area-inset-bottom));
		}
	}
</style>
