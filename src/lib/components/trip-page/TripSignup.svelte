<script lang="ts">
	import { enhance } from '$app/forms';
	import { config } from '#lib/config/index.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { formatShortDay, tripDays } from '#lib/trips/trips.ts';
	import Icon from '../Icon.svelte';
	import type { TripData } from './types.ts';

	/** Your own sign-up: the answer so far, and the form to give or change it. `failed`: the last try was refused, so the form stays open. */
	let { data, failed }: { data: TripData; failed: boolean } = $props();
	const saving = new FormState();
	const status = $derived(data.mine?.status);
	const going = $derived(status === 'angemeldet' || status === 'warteliste');
	const days = $derived(tripDays(data.trip));
	// Someone the trip isn't for sees it as an organiser or parent: not asked, but may come along.
	const asked = $derived(data.invited || !!status);
	const usualRole = $derived(data.invited ? 'musiker' : 'betreuer');
	// The day a later arrival or earlier departure is on; empty for the whole trip.
	let arrival = $state('');
	let departure = $state('');
	$effect.pre(() => {
		arrival = going ? (data.mine?.arrival ?? '') : '';
		departure = going ? (data.mine?.departure ?? '') : '';
	});
</script>

{#snippet signupForm()}
	<form method="POST" action="?/signup" class="signup" use:enhance={saving.submit()}>
		<!-- One or more: a parent can come along as Begleitperson and play in the orchestra too.
		     Young members come as Musiker·in only, so they get no choice. -->
		{#if data.roles.length === 1}
			<input type="hidden" name="role" value={data.roles[0]} />
		{:else}
			<fieldset class="pick">
				<legend>{t.trips.signup.role}</legend>
				<p class="hint">{t.trips.signup.roleHint}</p>
				<div class="chips">
					{#each data.roles as role (role)}
						<label class="chip"><input type="checkbox" name="role" value={role} checked={(data.mine?.roles ?? [usualRole]).includes(role)} /><span><Icon name="check" size={14} />{t.trips.roles[role]}</span></label>
					{/each}
				</div>
			</fieldset>
		{/if}
		<!-- Later or earlier by a day of the trip, tapped rather than typed. -->
		{#if !data.young && days.length > 1}
			<fieldset class="pick">
				<legend>{t.trips.signup.arrival}</legend>
				<div class="chips">
					<label class="chip"><input type="radio" name="arrival" value="" bind:group={arrival} /><span>{t.trips.signup.fromStart}</span></label>
					{#each days.slice(1) as option (option)}
						<label class="chip"><input type="radio" name="arrival" value={option} bind:group={arrival} disabled={!!departure && option > departure} /><span>{formatShortDay(option, config.locale)}</span></label>
					{/each}
				</div>
			</fieldset>
			<fieldset class="pick">
				<legend>{t.trips.signup.departure}</legend>
				<div class="chips">
					{#each days.slice(0, -1) as option (option)}
						<label class="chip"><input type="radio" name="departure" value={option} bind:group={departure} disabled={!!arrival && option < arrival} /><span>{formatShortDay(option, config.locale)}</span></label>
					{/each}
					<label class="chip"><input type="radio" name="departure" value="" bind:group={departure} /><span>{t.trips.signup.toEnd}</span></label>
				</div>
			</fieldset>
		{/if}
		<label class="field">
			{t.trips.signup.note}
			<textarea name="note" rows="2" maxlength="2000" aria-describedby="note-hint">{going ? (data.mine?.note ?? '') : ''}</textarea>
			<span class="hint" id="note-hint">{t.trips.signup.noteHint}</span>
		</label>
		<div class="actions">
			<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{going ? t.trips.edit.save : t.trips.signup.go}</button>
			{#if asked && status !== 'abgemeldet'}
				<button class="btn ghost" formaction="?/decline" disabled={saving.busy}>{going ? t.trips.signup.cancel : t.trips.signup.decline}</button>
			{/if}
		</div>
	</form>
{/snippet}

<section class="ui-card answer" aria-labelledby="answer-title">
	{#if status === 'angemeldet'}
		<p class="status ok" id="answer-title"><span class="status-icon"><Icon name="check" size={18} /></span>{t.trips.signup.signedUp}</p>
	{:else if status === 'warteliste'}
		<p class="status warn" id="answer-title"><span class="status-icon"><Icon name="clock" size={18} /></span>{t.trips.signup.waiting(data.mine?.waitPlace ?? 0)}</p>
	{:else if status === 'abgemeldet'}
		<p class="status out" id="answer-title"><span class="status-icon"><Icon name="x" size={18} /></span>{t.trips.signup.cancelled}</p>
	{:else}
		<h2 id="answer-title">{data.open && asked ? t.trips.signup.ask : t.trips.signup.title}</h2>
	{/if}
	{#if data.mine?.parentPending}<p class="msg info">{t.trips.signup.waitsForParent}</p>{/if}

	{#if !data.open}
		<p class="muted">{t.trips.signup.closed}</p>
	{:else}
		{#if data.full && !going}<p class="msg info">{t.trips.signup.full}</p>{/if}
		{#if !asked}
			<p class="muted">{t.trips.signup.notAsked(data.trip.orchestras.join(', '))}</p>
		{/if}
		{#if status || !asked}
			<details class="ui-disclosure change" open={failed}>
				<summary>{asked ? t.trips.signup.update : t.trips.signup.joinAnyway}</summary>
				{@render signupForm()}
			</details>
		{:else}
			{@render signupForm()}
		{/if}
	{/if}
</section>

<style>
	/* Your answer. Answered, the card opens with a band in the answer's colour. */
	.answer {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
	}

	.answer h2 {
		font-size: var(--text-xl);
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 400;
	}

	.status {
		--tone: var(--text-muted);
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin: calc(-1 * var(--space-2));
		padding: var(--space-3);
		border-radius: var(--radius-m);
		background: color-mix(in oklab, var(--tone) 12%, transparent);
		font-weight: 600;
	}

	.status.ok {
		--tone: var(--ok);
	}

	.status.warn {
		--tone: var(--warn);
	}

	.status-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--tone);
		color: var(--surface);
	}

	.change > summary {
		color: var(--accent);
		font-size: var(--text-sm);
	}

	.change[open] > summary {
		margin-bottom: var(--space-3);
	}

	.signup {
		display: grid;
		gap: var(--space-5);
	}

	.pick {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.pick legend {
		margin-bottom: var(--space-2);
		padding: 0;
		font-size: var(--text-sm);
		font-weight: 650;
	}

	.pick .hint {
		margin-top: calc(-1 * var(--space-2));
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.chip {
		position: relative;
		cursor: pointer;
	}

	.chip input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.chip span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 40px;
		padding: 0 var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--surface);
		font-size: var(--text-sm);
		font-weight: 600;
		transition:
			background var(--fast) var(--ease),
			border-color var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	/* The tick shows only on chosen roles. */
	.chip span :global(svg) {
		display: none;
	}

	.chip:hover span {
		background: var(--surface-2);
	}

	.chip input:checked + span {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.chip input:checked + span :global(svg) {
		display: block;
	}

	.chip input:focus-visible + span {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.chip input:disabled + span {
		opacity: 0.4;
		cursor: not-allowed;
	}

	@media (pointer: coarse) {
		.chip span {
			min-height: var(--tap);
		}
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	@media (max-width: 480px) {
		.answer {
			padding: var(--space-4);
		}
	}
</style>
