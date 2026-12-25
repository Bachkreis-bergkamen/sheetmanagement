<script lang="ts">
	import { enhance } from '$app/forms';
	import { rankBuddies } from '#lib/buddies/buddies.ts';
	import BuddyCard from '#lib/components/BuddyCard.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { formatDay } from '#lib/events/format.ts';
	import { askFirst, FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { formatInstruments } from '#lib/music/my-parts.ts';

	/** Buddies for new members (#667): offer to help, see who is there for you, and for the admins, bring two together. */
	let { data, form } = $props();
	const tx = t.buddies;
	const saving = new FormState();

	let newcomer = $state('');
	const people = $derived(new Map(data.manage?.people.map((person) => [person.email, person]) ?? []));
	const chosen = $derived(people.get(newcomer));
	/** Those who offered, the best match first. */
	const offers = $derived.by(() => {
		if (!data.manage) return [];
		const list = data.manage.offers.flatMap((email) => people.get(email) ?? []);
		return chosen ? rankBuddies(chosen, list, data.manage.pairs) : list;
	});
	const looksAfter = (email: string) => data.manage?.pairs.filter((pair) => pair.buddy === email).length ?? 0;
	const name = (email: string) => people.get(email)?.name ?? '';
	const paired = $derived(form && 'paired' in form ? form.paired : null);
</script>

<Title title={tx.title} />
<PageHeader title={tx.title} lead={tx.lead} />

{#if form && 'message' in form && form.message}
	<p class="msg error" role="alert">{form.message}</p>
{:else if paired}
	<p class="msg ok" role="status">{tx.paired(paired.newcomer, paired.buddy)}</p>
{/if}

<div class="stack">
	{#if data.mine}<BuddyCard {...data.mine} />{/if}

	{#if data.offers !== null}
		<section class="ui-card" aria-labelledby="helfen">
			<h2 id="helfen">{tx.offer.title}</h2>
			<p>{data.offers ? tx.offer.on : tx.offer.off}</p>
			<form method="POST" action="?/offer" use:enhance={saving.submit()} onsubmit={data.offers && data.mine?.newcomers.length ? askFirst(tx.offer.confirmLeave) : undefined}>
				{#if !data.offers}<input type="hidden" name="an" value="1" />{/if}
				<button class="btn" class:secondary={data.offers} disabled={saving.busy}><Icon name={data.offers ? 'x' : 'heart'} size={16} />{data.offers ? tx.offer.leave : tx.offer.join}</button>
			</form>
			<p class="ui-hint">{tx.offer.note}</p>
		</section>
	{/if}

	{#if data.manage}
		<section class="ui-card" aria-labelledby="zusammen">
			<h2 id="zusammen">{tx.manage}</h2>
			{#if data.manage.offers.length}
				<form class="pair" method="POST" action="?/pair" use:enhance={saving.submit({ onSuccess: () => (newcomer = '') })}>
					<label class="field">
						{tx.newcomer}
						<select name="neu" bind:value={newcomer} required>
							<option value="">{tx.choosePerson}</option>
							{#each data.manage.people as person (person.email)}
								<option value={person.email}>{[person.name, formatInstruments(person.choices)].filter(Boolean).join(' · ')}</option>
							{/each}
						</select>
					</label>
					<label class="field">
						{tx.buddy}
						<!-- Drawn anew for each new member, so the best match is the one chosen. -->
						{#key newcomer}
							<select name="pate" required>
								{#each offers as person (person.email)}
									{@const busy = looksAfter(person.email)}
									<option value={person.email}>{[person.name, formatInstruments(person.choices), busy ? tx.busy(busy) : ''].filter(Boolean).join(' · ')}</option>
								{/each}
							</select>
						{/key}
					</label>
					<p class="ui-hint">{tx.best}{#if chosen?.young}{' '}<strong>{tx.young}</strong>{/if}</p>
					<button class="btn" disabled={saving.busy}><Icon name="users" size={16} />{tx.pair}</button>
				</form>
			{:else}
				<p>{tx.noOffers}</p>
			{/if}
		</section>

		<section aria-labelledby="laufend">
			<h2 id="laufend">{tx.running}</h2>
			{#if data.manage.pairs.length}
				<ul class="ui-list">
					{#each data.manage.pairs as pair (pair.newcomer)}
						<li>
							<span>{tx.pairLine(name(pair.buddy), name(pair.newcomer))}<small>{tx.ends(formatDay(pair.ends, config.locale))}</small></span>
							<form method="POST" action="?/end" use:enhance={saving.submit()} onsubmit={askFirst(tx.confirmEnd(name(pair.newcomer)))}>
								<input type="hidden" name="neu" value={pair.newcomer} />
								<button class="btn ghost small" disabled={saving.busy} aria-label="{tx.end}: {tx.pairLine(name(pair.buddy), name(pair.newcomer))}">{tx.end}</button>
							</form>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="msg info">{tx.none}</p>
			{/if}
		</section>
	{/if}
</div>

<style>
	.stack,
	section,
	.pair {
		display: grid;
		gap: var(--space-4);
	}

	section,
	.pair {
		gap: var(--space-3);
	}

	.btn {
		justify-self: start;
	}

	h2,
	p {
		margin: 0;
	}

	h2 {
		font-size: var(--text-lg);
	}

	select {
		width: 100%;
		min-width: 0;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-3) var(--space-4);
	}

	small {
		display: block;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
</style>
