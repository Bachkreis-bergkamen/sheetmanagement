<script lang="ts">
	import { enhance } from '$app/forms';
	import { config } from '#lib/config/index.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { MARK, optionLabel, type PollAnswer, type PollOption } from '#lib/polls/polls.ts';
	import AuthCard from '#lib/components/AuthCard.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PollAnswerBar from '#lib/components/PollAnswerBar.svelte';
	import PollChoice from '#lib/components/PollChoice.svelte';
	import PollDate from '#lib/components/PollDate.svelte';
	import PollProgress from '#lib/components/PollProgress.svelte';
	import Title from '#lib/components/Title.svelte';

	let { data, form } = $props();
	const saving = new FormState();
	const poll = $derived(data.poll);
	const deadline = $derived(poll?.deadline ? optionLabel({ date: poll.deadline }, config.locale).long : null);

	// The answers so far, changed here until saved.
	// svelte-ignore state_referenced_locally
	let choices = $state<Record<string, PollAnswer | undefined>>({ ...(data.poll?.choices ?? {}) });
	const done = $derived(poll?.options.filter((option) => choices[option.id]).length ?? 0);
	const allYes = () => {
		for (const option of poll?.options ?? []) choices[option.id] = 'yes';
	};
</script>

<Title title={poll?.title ?? t.polls.title} />

{#snippet when(option: PollOption)}
	<PollDate {option} />
	<span class="when">
		<strong>{optionLabel(option, config.locale).short}</strong>
		{#if option.start}<small>{optionLabel(option, config.locale).time}</small>{/if}
	</span>
{/snippet}

{#if poll}
	<div class="page">
		<header class="head">
			<h1>{poll.title}</h1>
			<p class="meta">
				{t.polls.by(poll.by)}
				{#if deadline && poll.open}· {t.polls.until(deadline)}{/if}
			</p>
			{#if poll.place}<p class="note">{poll.place}</p>{/if}
			{#if poll.note}<p class="note">{poll.note}</p>{/if}
		</header>

		{#if form?.error}<p class="msg error" role="alert">{form.error}</p>{/if}

		{#if data.editing}
			<form method="POST" use:enhance={saving.submit()}>
				<div class="ask">
					<h2>{t.polls.byLink.lead(poll.firstName)}</h2>
					<button type="button" class="btn secondary small" onclick={allYes}><Icon name="check" size={14} />{t.polls.byLink.allYes}</button>
					<p class="count" aria-live="polite">{t.polls.byLink.progress(done, poll.options.length)}</p>
					<PollProgress {done} of={poll.options.length} />
				</div>
				<ul class="options">
					{#each poll.options as option (option.id)}
						<li class="ui-card option">
							{@render when(option)}
							<PollChoice {option} bind:choice={choices[option.id]} />
						</li>
					{/each}
				</ul>
				<PollAnswerBar comment={poll.comment} busy={saving.busy} />
			</form>
		{:else if poll.open}
			<!-- Answered: the answer at a glance, and one tap to change it. -->
			<div class="band">
				<span class="circle"><Icon name="check" size={18} /></span>
				<span class="words" role="status">
					<strong>{t.polls.byLink.thanks(poll.firstName)}</strong>
					<small>{t.polls.byLink.change}</small>
				</span>
				<a class="btn ghost" href="?aendern"><Icon name="edit" size={16} />{t.polls.byLink.edit}</a>
			</div>
			<ul class="options">
				{#each poll.options as option (option.id)}
					{@const answer = poll.choices[option.id]}
					<li class="ui-card option result">
						{@render when(option)}
						<span class="answer {answer ?? ''}">{#if answer}<Icon name={MARK[answer]} size={14} />{t.polls.answer[answer]}{:else}{t.polls.byLink.noAnswer}{/if}</span>
					</li>
				{/each}
			</ul>
			{#if poll.comment}<p class="quote">„{poll.comment}“</p>{/if}
		{:else}
			<div class="band" class:quiet={!poll.chosen.length}>
				<span class="circle"><Icon name={poll.chosen.length ? 'calendar' : 'clock'} size={18} /></span>
				<strong class="words">{poll.chosen.length ? t.polls.byLink.decided(poll.chosen.length) : t.polls.byLink.over}</strong>
			</div>
			{#if poll.chosen.length}
				<ul class="options">
					{#each poll.chosen as { option, calendarUrl } (option.id)}
						<li class="ui-card option">
							{@render when(option)}
							<a class="btn secondary small" href={calendarUrl} target="_blank" rel="noopener noreferrer"><Icon name="calendar" size={14} />{t.polls.toCalendar}</a>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		<a class="link" href="/termine/{poll.id}">{t.polls.byLink.toApp}<Icon name="chevron" size={16} /></a>
	</div>
{:else}
	<AuthCard>
		<h1>{t.polls.title}</h1>
		<p class="msg error" role="alert">{t.polls.byLink.invalid}</p>
		<a class="link" href="/anmelden">{t.email.toSignIn}</a>
	</AuthCard>
{/if}

<style>
	.page {
		display: grid;
		gap: var(--space-5);
		max-width: 680px;
		margin: 0 auto;
	}

	.head {
		display: grid;
		gap: var(--space-2);
	}

	h1,
	h2,
	p {
		margin: 0;
	}

	.meta,
	.count {
		color: var(--text-muted);
	}

	.note {
		max-width: 60ch;
	}

	.ask {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		margin-bottom: var(--space-4);
	}

	.ask h2 {
		font-size: var(--text-xl);
	}

	.count {
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.count,
	.ask > :global(.progress) {
		grid-column: 1 / -1;
	}

	.options {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	form .options {
		margin-bottom: var(--space-4);
	}

	.option {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) var(--space-4);
		padding: var(--space-3) var(--space-4);
	}

	/* The answer stays at the right edge, one under the other, whatever its length. */
	.option.result {
		flex-wrap: nowrap;
	}

	.result .when {
		min-width: 0;
	}

	.result .answer {
		flex: none;
	}

	.when {
		display: grid;
		flex: 1;
		gap: 2px;
		min-width: 150px;
	}

	.when strong {
		font-weight: 650;
	}

	.when small,
	.words small {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	/* The answered state's band: the status colour behind the sentence, its solid circle before it. */
	.band {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-m);
		background: color-mix(in oklab, var(--ok) 12%, transparent);
	}

	.band .btn {
		background: var(--surface);
	}

	.circle {
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: var(--radius-pill);
		background: var(--ok);
		color: var(--surface);
	}

	.band.quiet {
		background: var(--surface-2);
	}

	.quiet .circle {
		background: var(--text-muted);
	}

	.words {
		display: grid;
		flex: 1;
		min-width: 180px;
	}

	.band .words small {
		color: var(--text);
	}

	.answer {
		--tone: var(--text-muted);
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-pill);
		background: color-mix(in oklab, var(--tone) 12%, transparent);
		color: var(--tone);
		font-size: var(--text-xs);
		font-weight: 650;
	}

	.answer.yes {
		--tone: var(--ok);
	}

	.answer.maybe {
		--tone: var(--warn);
	}

	.answer.no {
		--tone: var(--danger);
	}

	.quote {
		color: var(--text-muted);
		font-style: italic;
	}

	.link {
		display: inline-flex;
		align-items: center;
		justify-self: start;
		gap: var(--space-1);
		color: var(--accent);
		font-weight: 600;
	}
</style>
