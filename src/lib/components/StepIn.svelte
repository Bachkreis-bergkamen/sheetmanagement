<script lang="ts">
	import { Copier } from '#lib/clipboard.svelte.ts';
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { fitting, type StandIn } from '#lib/signups/step-in.ts';
	import Icon from './Icon.svelte';
	import ShareButton from './ShareButton.svelte';

	/**
	 * Who could take an empty chair (#616): a list to choose from, and a message to them, ready to
	 * share or copy. The app sends nothing itself.
	 */
	interface Props {
		people: StandIn[];
		chair: { instrument: string; part: string };
		concert: { title: string; when: string; place?: string; program: string[]; url: string };
		onclose: () => void;
	}
	let { people, chair, concert, onclose }: Props = $props();
	const texts = t.bestuhlung.stepIn;

	let dialog = $state<HTMLDialogElement>();
	$effect(() => dialog?.showModal());
	const copier = new Copier();
	const familyOf = (name: string) => config.instruments.find((instrument) => instrument.name === name)?.family;
	const found = $derived(fitting(people, chair.instrument, familyOf));
	let chosen = $state.raw<StandIn | null>(null);
	const message = $derived(chosen && texts.message({ name: chosen.name.split(' ')[0], part: chair.part, ...concert }));
	const why = (person: StandIn) => (person.why === 'other' ? texts.other(person.orchestras?.join(', ') ?? '') : texts[person.why]);
</script>

{#snippet list(group: StandIn[])}
	<ul>
		{#each group as person, i (i)}
			<li>
				<button type="button" class="person" aria-expanded={chosen === person} onclick={() => (chosen = chosen === person ? null : person)}>
					<span class="about"><strong>{person.name}</strong><span>{person.plays.map((each) => each.label).join(', ')} · {why(person)}</span></span>
					<Icon name="mail" size={18} />
				</button>
				{#if chosen === person && message}
					<div class="message">
						<p>{message}<br />{new URL(concert.url, location.href).toString()}</p>
						<div class="actions">
							<ShareButton class="btn" title={concert.title} text={message} url={concert.url} />
							<button type="button" class="btn ghost" onclick={() => copier.copy(`${message}\n${new URL(concert.url, location.href)}`)}><Icon name={copier.copied ? 'check' : 'note'} size={16} />{copier.copied ? texts.copied : texts.copy}</button>
						</div>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<dialog bind:this={dialog} {onclose} onclick={(event) => event.target === dialog && dialog?.close()} aria-labelledby="step-in-title">
	<div class="inside">
		<header>
			<h2 id="step-in-title">{texts.title(chair.part)}</h2>
			<button type="button" class="close" onclick={() => dialog?.close()} aria-label={texts.close}><Icon name="x" size={18} /></button>
		</header>
		<p class="muted">{texts.lead}</p>
		{#if found.same.length}
			{@render list(found.same)}
		{:else}
			<p>{texts.none}</p>
		{/if}
		{#if found.family.length}
			<details open={!found.same.length}>
				<summary>{texts.family((t.piece.groups as Record<string, string>)[familyOf(chair.instrument) ?? ''] ?? '', found.family.length)}</summary>
				{@render list(found.family)}
			</details>
		{/if}
	</div>
</dialog>

<style>
	dialog {
		width: min(520px, calc(100vw - 2 * var(--space-4)));
		max-height: min(80dvh, 720px);
		padding: 0;
		border: 0;
		border-radius: var(--radius-l);
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-raised);
	}

	dialog::backdrop {
		background: var(--scrim);
	}

	.inside {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h2,
	p {
		margin: 0;
	}

	h2 {
		font-size: var(--text-xl);
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.close {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--tap);
		height: var(--tap);
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}

	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li + li {
		border-top: 1px solid var(--hairline);
	}

	.person {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		width: 100%;
		min-height: 56px;
		padding: var(--space-2) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.person :global(svg) {
		flex: none;
		color: var(--accent);
	}

	.about {
		display: grid;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.about span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.message {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-m);
		background: var(--accent-soft);
	}

	.message p {
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	summary {
		min-height: var(--tap);
		align-content: center;
		font-weight: 600;
		cursor: pointer;
	}
</style>
