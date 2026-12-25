<script lang="ts">
	import { enhance } from '$app/forms';
	import { Copier } from '#lib/clipboard.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import { askFirst, FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';

	/** The links for people helping out at a concert (#620), one per name put down by hand on its Bestuhlungsplan. */
	let { people, concert }: { people: { id: string; name: string; part: string; url: string | null }[]; concert: string } = $props();
	const tx = t.standIns;
	const saving = new FormState();
	const copier = new Copier();
	let copiedId = $state('');
	const copy = (id: string, url: string) => {
		copiedId = id;
		void copier.copy(url);
	};
	const mail = (name: string, url: string) => `mailto:?subject=${encodeURIComponent(tx.mailSubject(concert))}&body=${encodeURIComponent(tx.mailBody(name.split(/\s+/)[0], concert, url))}`;
</script>

<section class="no-print" aria-labelledby="stand-ins">
	<h2 class="ui-label" id="stand-ins">{tx.title}</h2>
	<p class="ui-hint">{people.length ? tx.lead : tx.none}</p>
	{#if people.length}
		<ul class="ui-list">
			{#each people as person (person.id)}
				<li>
					<span class="who"><strong>{person.name}</strong><span class="ui-hint">{person.part}</span></span>
					{#if person.url}
						{@const url = person.url}
						{@const copied = copier.copied && copiedId === person.id}
						<button type="button" class="btn small" onclick={() => copy(person.id, url)}><Icon name={copied ? 'check' : 'link'} size={14} />{copied ? tx.copied : tx.copy}<span class="sr-only"> ({person.name})</span></button>
						<a class="btn secondary small" href={mail(person.name, url)}><Icon name="mail" size={14} />{tx.send}<span class="sr-only"> ({person.name})</span></a>
						<form method="POST" action="?/blockLink" use:enhance={saving.submit()} onsubmit={askFirst(tx.confirmBlock(person.name))}>
							<input type="hidden" name="id" value={person.id} />
							<button class="btn ghost small" disabled={saving.busy}><Icon name="lock" size={14} />{tx.block}<span class="sr-only"> ({person.name})</span></button>
						</form>
					{:else}
						<form method="POST" action="?/link" use:enhance={saving.submit()}>
							<input type="hidden" name="id" value={person.id} />
							<button class="btn secondary small" disabled={saving.busy}><Icon name="link" size={14} />{tx.create}<span class="sr-only"> ({person.name})</span></button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	section {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-6);
	}

	p {
		margin: 0;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-4);
	}

	.who {
		display: grid;
		flex: 1 1 10rem;
	}
</style>
