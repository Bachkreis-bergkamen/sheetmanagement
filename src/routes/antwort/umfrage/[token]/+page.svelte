<script lang="ts">
	import { enhance } from '$app/forms';
	import { config } from '#lib/config/index.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { optionLabel, type PollAnswer } from '#lib/polls/polls.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PollChoice from '#lib/components/PollChoice.svelte';
	import PollDate from '#lib/components/PollDate.svelte';
	import Title from '#lib/components/Title.svelte';

	let { data, form } = $props();
	const saving = new FormState();
	const poll = $derived(data.poll);
	const deadline = $derived(poll?.deadline ? optionLabel({ date: poll.deadline }, config.locale).long : null);

	// The answers so far, changed here until saved.
	// svelte-ignore state_referenced_locally
	let choices = $state<Record<string, PollAnswer | undefined>>({ ...(data.poll?.choices ?? {}) });
</script>

<Title title={poll?.title ?? t.polls.title} />

<div class="page">
	{#if poll}
		<header class="head">
			<h1>{poll.title}</h1>
			<p class="meta">
				{t.polls.by(poll.by)}
				{#if deadline && poll.open}· {t.polls.until(deadline)}{/if}
			</p>
			{#if poll.note}<p class="note">{poll.note}</p>{/if}
		</header>

		{#if form?.error}<p class="msg error" role="alert">{form.error}</p>{/if}

		{#if poll.open}
			<p class="lead">{t.polls.byLink.lead(poll.firstName)}</p>
			<form method="POST" use:enhance={saving.submit()}>
				<ul class="options">
					{#each poll.options as option (option.id)}
						{@const when = optionLabel(option, config.locale)}
						<li class="ui-card option">
							<PollDate {option} />
							<span class="when">{when.time || when.long}</span>
							<PollChoice {option} bind:choice={choices[option.id]} />
						</li>
					{/each}
				</ul>
				<label class="field">
					{t.polls.comment}
					<input name="comment" value={poll.comment} maxlength="300" autocomplete="off" />
				</label>
				{#if form?.saved}
					<p class="msg ok" role="status"><Icon name="check" size={16} />{t.polls.saved} {t.polls.byLink.change}</p>
				{/if}
				<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{t.polls.save}</button>
			</form>
		{:else}
			<p class="lead">{t.polls.byLink.over}</p>
			{#if poll.chosen.length}
				<ul class="options">
					{#each poll.options.filter((option) => poll.chosen.includes(option.id)) as option (option.id)}
						<li class="ui-card option">
							<PollDate {option} />
							<span class="when">{t.polls.chosen}: {optionLabel(option, config.locale).long}</span>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		<a class="link" href="/termine/{poll.id}">{t.polls.byLink.toApp}</a>
	{:else}
		<h1>{t.polls.title}</h1>
		<p class="msg error" role="alert">{t.polls.byLink.invalid}</p>
		<a class="link" href="/anmelden">{t.email.toSignIn}</a>
	{/if}
</div>

<style>
	.page {
		display: grid;
		gap: var(--space-4);
		max-width: 640px;
		margin: 0 auto;
	}

	.head,
	form {
		display: grid;
		gap: var(--space-3);
	}

	h1,
	.meta,
	.note,
	.lead,
	.msg {
		margin: 0;
	}

	.meta {
		color: var(--text-muted);
	}

	.lead {
		font-size: var(--text-lg);
		font-weight: 600;
	}

	.options {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.option {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) var(--space-4);
		padding: var(--space-3) var(--space-4);
	}

	.when {
		flex: 1;
		min-width: 160px;
		font-weight: 650;
	}

	form .btn {
		justify-self: start;
	}

	.link {
		justify-self: start;
		color: var(--accent);
		font-weight: 600;
	}

	@media (max-width: 560px) {
		form .btn {
			justify-self: stretch;
		}
	}
</style>
