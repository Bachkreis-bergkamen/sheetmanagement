<script lang="ts">
	import { enhance } from '$app/forms';
	import { Copier } from '#lib/clipboard.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PasswordFields from '#lib/components/PasswordFields.svelte';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { PageProps } from './$types';

	/** How the member signs in: a password, a personal link, connected apps. */
	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();
	const passwords = new FormState();
	const links = new FormState();
	const apps = new FormState();
	// Without a clipboard the fields below are selectable.
	const copier = new Copier();
	const appCopier = new Copier();
	const everywhere = new FormState();
	/** This device's push address, so its notifications stay on. */
	let endpoint = $state('');
	$effect(() => {
		void navigator.serviceWorker
			?.getRegistration()
			.then((found) => found?.pushManager?.getSubscription())
			.then((subscription) => (endpoint = subscription?.endpoint ?? ''))
			.catch(() => {});
	});
	const linkConfirm = $derived(data.accessLink?.viaLink ? t.ownLink.confirmRenewViaLink : t.ownLink.confirmRenew);
</script>

{#if data.member && data.password}
	<!-- Email and password sign-in: set one here, or change it with the current one. -->
	<section class="ui-card feed" id="passwort">
		<h2><Icon name="shield" size={18} />{t.password.profileTitle}</h2>
		<p class="muted">{data.password.has ? t.password.profileHas(data.email) : t.password.profileNone(data.email)}</p>
		{#if form && 'passwordSaved' in form}<p class="msg ok" role="status">{t.password.saved}</p>{/if}
		<form class="password-form" method="POST" action="?/password" use:enhance={passwords.submit({ reset: true })}>
			{#if data.password.has}
				<label class="field">
					{t.password.current}
					<input name="current" type="password" autocomplete="current-password" required maxlength="200" />
				</label>
			{/if}
			<PasswordFields email={data.email} problem={form && 'passwordProblem' in form ? form.passwordProblem : null} />
			{#if form && 'passwordMessage' in form && form.passwordMessage}<p class="msg error" role="alert">{form.passwordMessage}</p>{/if}
			<div class="feed-actions">
				<button class="btn secondary" disabled={passwords.busy}>{data.password.has ? t.password.change : t.password.set}</button>
				{#if data.password.has}<a class="muted small" href="/auth/passwort">{t.password.forgot}</a>{/if}
			</div>
		</form>
	</section>
{/if}

{#if data.member && data.accessLink}
	<!-- A personal link to sign in without a password or Google, e.g. on a second device. -->
	<section class="ui-card feed" id="zugangslink">
		<h2><Icon name="link" size={18} />{t.ownLink.title}</h2>
		<p class="muted">{t.ownLink.lead}</p>
		{#if form && 'linkMessage' in form && form.linkMessage}<p class="msg error" role="alert">{form.linkMessage}</p>{/if}
		{#if form && 'linkRevoked' in form}<p class="msg ok" role="status">{t.ownLink.revoked}</p>{/if}
		{#if data.accessLink.state === 'not-set-up'}
			<p class="msg info">{t.feed.notSetUp}</p>
		{:else if form && 'link' in form && form.link}
			<div class="feed-actions">
				<button class="btn secondary" type="button" onclick={() => copier.copy(form && 'link' in form ? String(form.link) : '')}>
					<Icon name={copier.copied ? 'check' : 'link'} size={16} />{copier.copied ? t.feed.copied : t.feed.copy}
				</button>
			</div>
			<input class="feed-url" readonly value={form.link} aria-label={t.ownLink.title} onfocus={(event) => event.currentTarget.select()} />
			<p class="muted small">{t.ownLink.keep}</p>
		{:else if data.accessLink.state === 'active'}
			<div class="feed-actions">
				<form method="POST" action="?/link" use:enhance={links.submit()}>
					<input type="hidden" name="mode" value="show" />
					<button class="btn secondary" disabled={links.busy}><Icon name="eye" size={16} />{t.ownLink.show}</button>
				</form>
			</div>
		{:else}
			<form method="POST" action="?/link" use:enhance={links.submit()}>
				<input type="hidden" name="mode" value="new" />
				<button class="btn secondary" disabled={links.busy}><Icon name="link" size={16} />{t.ownLink.create}</button>
			</form>
		{/if}
		{#if data.accessLink.state === 'active'}
			<div class="ui-actions">
				<form method="POST" action="?/link" use:enhance={links.submit()} onsubmit={(event) => confirm(linkConfirm) || event.preventDefault()}>
					<input type="hidden" name="mode" value="new" />
					<button disabled={links.busy}>{t.feed.renew}</button>
				</form>
				<form
					method="POST"
					action="?/link"
					use:enhance={links.submit()}
					onsubmit={(event) => confirm(data.accessLink?.viaLink ? t.ownLink.confirmRevokeViaLink : t.ownLink.confirmRevoke) || event.preventDefault()}
				>
					<input type="hidden" name="mode" value="revoke" />
					<button disabled={links.busy}>{t.feed.revoke}</button>
				</form>
			</div>
		{/if}
	</section>
{/if}

{#if data.member && data.apps}
	<!-- AI assistants connected over MCP (docs/wiki/MCP.md): what may act in the member's name. -->
	<section class="ui-card feed" id="apps">
		<h2><Icon name="sparkle" size={18} />{t.mcp.profile.title}</h2>
		<p class="muted">{t.mcp.profile.lead}</p>
		{#if form && 'appMessage' in form && form.appMessage}<p class="msg error" role="alert">{form.appMessage}</p>{/if}
		{#if form && 'appRevoked' in form}<p class="msg ok" role="status">{t.mcp.profile.revoked}</p>{/if}
		{#if data.apps.list.length}
			<ul class="apps">
				{#each data.apps.list as app (app.id)}
					<li>
						<span>
							<strong>{app.name}</strong>
							<small class="muted">{app.host} · {app.write ? t.mcp.profile.readWrite : t.mcp.profile.read}</small>
							<small class="muted">{t.mcp.profile.since(app.since)} · {t.mcp.profile.used(app.used)}</small>
						</span>
						<form method="POST" action="?/appRevoke" use:enhance={apps.submit()} onsubmit={(event) => confirm(t.mcp.profile.confirmRevoke(app.name)) || event.preventDefault()}>
							<input type="hidden" name="id" value={app.id} />
							<button class="btn small ghost" disabled={apps.busy}>{t.mcp.profile.revoke}</button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="muted small">{t.mcp.profile.none}</p>
		{/if}
		<p class="muted small">{t.mcp.profile.howTo}</p>
		<div class="feed-actions">
			<button class="btn ghost" type="button" onclick={() => appCopier.copy(data.apps?.url ?? '')}>
				<Icon name={appCopier.copied ? 'check' : 'link'} size={16} />{appCopier.copied ? t.mcp.profile.copied : t.mcp.profile.copy}
			</button>
		</div>
		<input class="feed-url" readonly value={data.apps.url} aria-label={t.mcp.profile.title} onfocus={(event) => event.currentTarget.select()} />
	</section>
{/if}

{#if data.member}
	<section class="ui-card feed" id="ueberall">
		<h2><Icon name="logout" size={18} />{t.everywhere.title}</h2>
		<p class="muted">{t.everywhere.lead}</p>
		<p class="muted small">{t.everywhere.also}{#if data.accessLink?.state === 'active'}{' '}{t.everywhere.link}{/if}</p>
		{#if form && 'everywhereMessage' in form && form.everywhereMessage}<p class="msg error" role="alert">{form.everywhereMessage}</p>{/if}
		{#if form && 'everywhereDone' in form}<p class="msg ok" role="status">{t.everywhere.done}</p>{/if}
		<form method="POST" action="?/everywhere" use:enhance={everywhere.submit()} onsubmit={(event) => confirm(t.everywhere.confirm) || event.preventDefault()}>
			<input type="hidden" name="endpoint" value={endpoint} />
			<button class="btn secondary" disabled={everywhere.busy}><Icon name="logout" size={16} />{t.everywhere.title}</button>
		</form>
	</section>
{/if}
