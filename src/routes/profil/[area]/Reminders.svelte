<script lang="ts">
	import { enhance } from '$app/forms';
	import { Copier } from '#lib/clipboard.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PushSettings from '#lib/components/PushSettings.svelte';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { PageProps } from './$types';

	/** How the member hears about dates: on their devices, by email, in their own calendar. */
	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();
	const mails = new FormState();
	const feeds = new FormState();
	// Without a clipboard the field below is selectable.
	const copier = new Copier();
</script>

{#if data.push}
	<PushSettings publicKey={data.push.publicKey} endpoints={data.push.endpoints} />
{/if}

<!-- Reminders by email (#123), for members without notifications; the link in every reminder leads here. -->
{#if data.mail}
	<section class="ui-card feed" id="email">
		<h2><Icon name="mail" size={18} />{t.email.profileTitle}</h2>
		<p class="muted">{t.email.profileLead(data.email)}</p>
		<p>{data.mail.off ? t.email.profileOff : t.email.profileOn}</p>
		<form method="POST" action="?/mail" use:enhance={mails.submit()}>
			<input type="hidden" name="off" value={data.mail.off ? 'false' : 'true'} />
			<button class="btn secondary" disabled={mails.busy}>{data.mail.off ? t.email.turnOn : t.email.turnOff}</button>
		</form>
		{#if form && 'mailMessage' in form && form.mailMessage}<p class="msg error" role="alert">{form.mailMessage}</p>{/if}
	</section>
{/if}

<!-- The member's dates in their own calendar app (#122). -->
{#if data.feed}
	<section class="ui-card feed" id="kalender">
		<h2><Icon name="calendar" size={18} />{t.feed.title}</h2>
		<p class="muted">{t.feed.lead}</p>
		{#if form && 'feedMessage' in form && form.feedMessage}<p class="msg error" role="alert">{form.feedMessage}</p>{/if}
		{#if data.feed.state === 'not-set-up'}
			<p class="msg info">{t.feed.notSetUp}</p>
		{:else if data.feed.state === 'none'}
			<form method="POST" action="?/feed" use:enhance={feeds.submit()}>
				<button class="btn secondary" disabled={feeds.busy}><Icon name="link" size={16} />{t.feed.create}</button>
			</form>
		{:else}
			<div class="feed-actions">
				<a class="btn secondary" href={data.feed.webcal}><Icon name="calendar" size={16} />{t.feed.subscribe}</a>
				<button class="btn ghost" type="button" onclick={() => copier.copy(data.feed?.state === 'active' ? data.feed.url : '')}>
					<Icon name={copier.copied ? 'check' : 'link'} size={16} />{copier.copied ? t.feed.copied : t.feed.copy}
				</button>
			</div>
			<input class="feed-url" readonly value={data.feed.url} aria-label={t.feed.title} onfocus={(event) => event.currentTarget.select()} />
			<p class="muted small">{t.feed.hint}</p>
			<div class="ui-actions">
				<form method="POST" action="?/feed" use:enhance={feeds.submit()} onsubmit={(event) => confirm(t.feed.confirmRenew) || event.preventDefault()}>
					<button disabled={feeds.busy}>{t.feed.renew}</button>
				</form>
				<form method="POST" action="?/feedRevoke" use:enhance={feeds.submit()} onsubmit={(event) => confirm(t.feed.confirmRevoke) || event.preventDefault()}>
					<button disabled={feeds.busy}>{t.feed.revoke}</button>
				</form>
			</div>
		{/if}
	</section>
{/if}
