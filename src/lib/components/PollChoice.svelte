<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { ANSWERS, MARK, optionLabel, type PollAnswer, type PollOption } from '#lib/polls/polls.ts';
	import Icon from './Icon.svelte';

	/** Yes, maybe or no for one date of a poll, as the form field "choice:<option id>". */
	let { option, choice = $bindable() }: { option: PollOption; choice: PollAnswer | undefined } = $props();
</script>

<fieldset class="mine">
	<legend class="sr-only">{optionLabel(option, config.locale).long}</legend>
	{#each ANSWERS as answer (answer)}
		<label class="choice {answer}">
			<input type="radio" name="choice:{option.id}" value={answer} bind:group={choice} />
			<span><Icon name={MARK[answer]} size={14} />{t.polls.answer[answer]}</span>
		</label>
	{/each}
</fieldset>

<style>
	.mine {
		display: flex;
		gap: 4px;
		margin: 0;
		padding: 3px;
		border: 0;
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.choice {
		position: relative;
		cursor: pointer;
	}

	.choice input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.choice span {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		height: 34px;
		padding: 0 var(--space-3);
		border-radius: var(--radius-s);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 650;
		transition:
			background var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	.choice input:focus-visible + span {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}

	.choice.yes input:checked + span {
		background: var(--ok);
		color: var(--surface);
	}

	.choice.maybe input:checked + span {
		background: var(--warn);
		color: var(--surface);
	}

	.choice.no input:checked + span {
		background: var(--surface);
		color: var(--danger);
		box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--danger) 40%, transparent);
	}

	@media (max-width: 560px) {
		.mine {
			width: 100%;
		}

		.choice {
			flex: 1;
		}

		.choice span {
			justify-content: center;
			width: 100%;
		}
	}
</style>
