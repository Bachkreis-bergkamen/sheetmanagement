<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { Copier } from '#lib/clipboard.svelte.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { formatDay } from '#lib/events/format.ts';
	import { askFirst, FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { mailTo } from '#lib/newcomers/newcomers.ts';

	/** Who asked to play along on the website (#621): answer them, then invite them with one tap. */
	let { data, form } = $props();
	const tx = t.newcomers;
	const saving = new FormState();
	const copier = new Copier();
	const invited = $derived(form && 'invited' in form ? form.invited : null);
	const orchestra = $derived(page.data.orchestraName as string);
	const day = (iso: string) => formatDay(iso.slice(0, 10), config.locale);
</script>

<Title title={tx.title} />
<Crumbs items={[{ href: '/admin', label: t.admin.title }]} />
<PageHeader title={tx.title} lead={tx.lead(data.keepDays)} />

{#if form && 'message' in form && form.message}
	<p class="msg error" role="alert">{form.message}</p>
{:else if invited}
	<section class="ui-card invited" role="status">
		<p><Icon name="check" size={16} /> {tx.invited(invited.name)}</p>
		<div class="actions">
			<a class="btn" href={mailTo(invited.email, tx.inviteSubject(orchestra), tx.inviteBody(invited.name, orchestra, invited.url))}><Icon name="mail" size={16} />{tx.sendInvite}</a>
			<button class="btn secondary" type="button" onclick={() => copier.copy(invited.url)}><Icon name={copier.copied ? 'check' : 'link'} size={16} />{copier.copied ? t.admin.copied : t.admin.copy}</button>
		</div>
		<p class="ui-hint">{tx.invitedHint}</p>
	</section>
{/if}

{#if data.people.length}
	<ul class="ui-list">
		{#each data.people as person (person.email)}
			<li>
				<div class="who">
					<Avatar name={person.name} instrument={person.instrument} />
					<span class="about">
						<strong>{person.name}</strong>
						<span>{[person.instrument, person.orchestra].filter(Boolean).join(' · ')}</span>
						<span class="ui-hint">{person.email}</span>
						<span class="ui-hint">{[tx.asked(day(person.askedAt)), person.answeredAt && tx.answeredOn(day(person.answeredAt))].filter(Boolean).join(' · ')} · {tx.goes(day(person.goesOn))}</span>
					</span>
					<span class="state" class:open={!person.answeredAt}>{person.answeredAt ? tx.answered : tx.open}</span>
				</div>
				<div class="actions">
					<a class="btn small" class:secondary={!!person.answeredAt} href={mailTo(person.email, tx.replySubject(orchestra), tx.replyBody(person.name))}><Icon name="mail" size={14} />{tx.reply}</a>
					<form method="POST" action="?/answered" use:enhance={saving.submit()}>
						<input type="hidden" name="email" value={person.email} />
						{#if person.answeredAt}<input type="hidden" name="offen" value="1" />{/if}
						<button class="btn ghost small" disabled={saving.busy}>{person.answeredAt ? tx.reopen : tx.markAnswered}</button>
					</form>
					{#if data.canInvite}
						<form method="POST" action="?/invite" use:enhance={saving.submit({ onSuccess: () => window.scrollTo({ top: 0 }) })}>
							<input type="hidden" name="email" value={person.email} />
							<button class="btn small" class:secondary={!person.answeredAt} disabled={saving.busy}><Icon name="link" size={14} />{tx.invite}</button>
						</form>
					{/if}
					<form method="POST" action="?/remove" use:enhance={saving.submit()} onsubmit={askFirst(tx.confirmRemove(person.name))}>
						<input type="hidden" name="email" value={person.email} />
						<button class="btn ghost small" disabled={saving.busy}><Icon name="trash" size={14} />{tx.remove}</button>
					</form>
				</div>
			</li>
		{/each}
	</ul>
{:else}
	<p class="msg info">{tx.empty}</p>
{/if}

<style>
	li {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
	}

	.who {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
	}

	.about {
		display: grid;
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.state {
		flex: none;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.state.open {
		color: var(--warn);
		font-weight: 600;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.invited {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-5);
	}

	.invited p {
		margin: 0;
	}
</style>
