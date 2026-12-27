<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import * as t from '#lib/i18n/texts.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import { install } from '#lib/install/state.svelte.ts';
	import { formatInstruments } from '#lib/music/my-parts.ts';
	import { totalSeconds } from '#lib/practice/practice.ts';
	import { areasOf, movedTo } from '#lib/profile/areas.ts';
	import { startTour } from '#lib/tour/state.svelte.ts';
	import SettingRow from './SettingRow.svelte';

	/** The profile (#625): one row per area with its current state, each opening its own page. */
	let { data } = $props();
	const name = $derived(data.member?.name || data.user?.name || '');
	const areas = $derived(areasOf(data));
	const states = t.profileAreas.states;
	const groups = t.profileAreas.groups;
	const parentOnly = $derived(data.member?.status === 'eltern');
	const list = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

	const plays = $derived(data.member && !parentOnly ? list([formatInstruments(data.member.choices), data.member.orchestras.join(', ')]) || states.noInstrument : '');
	const duty = $derived(data.duties?.[0]);
	const reminders = $derived(
		list([
			data.push?.endpoints.length ? states.devices(data.push.endpoints.length) : undefined,
			data.mail && !data.mail.off ? states.byMail : undefined,
			data.feed?.state === 'active' ? states.ownCalendar : undefined
		]) || states.off
	);
	const practice = $derived(data.practice?.on || data.practice?.days.length ? t.practice.duration(totalSeconds(data.practice.days)) : states.off);

	/** Other accounts kept on this device, to switch to. */
	const others = $derived((data.accounts ?? []).filter((account) => account.email.toLowerCase() !== data.email.toLowerCase()));

	/** Set before the page draws (app.html), so only the browser knows it. */
	let look = $state('');
	onMount(() => {
		// The sections of the former long page are pages now: links in mails and bookmarks still arrive.
		const moved = movedTo(location.hash);
		if (moved) void goto(moved, { replaceState: true });
		const { theme, textSize } = document.documentElement.dataset;
		look = list([
			theme === 'light' || theme === 'dark' ? t.theme[theme] : t.theme.system,
			textSize === 'small' || textSize === 'large' ? t.profileAreas.states.text(t.textSize[textSize]) : undefined
		]);
	});
</script>

<Title title={t.profile.title} />
<PageHeader title={t.profile.title} />

<div class="stack">
	<!-- Who is signed in, and where their choices show up. -->
	<section class="ui-card account">
		<Avatar {name} instrument={data.user?.instrument} size={52} />
		<div class="who">
			<strong>{name}</strong>
			<span>{data.email}</span>
		</div>
		<a class="btn secondary" href="/meine-noten"><Icon name="parts" size={16} />{t.nav.myParts}</a>
	</section>

	{#if !data.member}<p class="msg info">{t.profile.notMember}</p>{/if}

	{#if data.member}
		<section>
			<h2 class="ui-label">{groups.orchestra}</h2>
			<ul class="ui-list">
				<SettingRow href="/profil/angaben" icon="user" title={t.profileAreas.sections.about} state={plays} tour={parentOnly ? undefined : 'instruments'} />
				{#if areas.includes('dienste') && duty}
					<SettingRow href="/profil/dienste" icon="users" title={t.duties.mineTitle} state={list([duty.task, duty.day])} />
				{/if}
				{#if areas.includes('leihinstrumente')}
					<SettingRow href="/profil/leihinstrumente" icon="loan" title={t.lending.mine} state={(data.lent ?? []).map((loan) => loan.name).join(', ')} />
				{/if}
				{#if data.photos}
					<SettingRow href="/profil/fotos" icon="camera" title={t.photos.title} state={states.photos[data.photos.answer]} />
				{/if}
				{#if !parentOnly}
					<!-- Looking after new members (#667). -->
					<SettingRow href="/patenschaften" icon="users" title={t.buddies.title} state={t.buddies.profileState} />
				{/if}
			</ul>
		</section>
	{/if}

	<section>
		<h2 class="ui-label">{groups.app}</h2>
		<ul class="ui-list">
			{#if areas.includes('hinweise')}
				<SettingRow href="/profil/hinweise" icon="bell" title={t.profileAreas.sections.notify} state={reminders} tour={data.push || data.mail ? 'notifications' : undefined} />
			{/if}
			<SettingRow href="/profil/ansicht" icon="sun" title={t.profileAreas.sections.look} state={look} tour="view" />
			<!-- The app on the home screen (#279): the guide, also once it's installed. -->
			<SettingRow
				href="/install"
				icon={install.installed ? 'check' : 'download'}
				title={t.install.title(data.orchestraShortName)}
				state={install.installed ? t.install.entryInstalled : t.install.entryHint}
				tour={install.installed ? undefined : 'install'}
			/>
			<!-- The tour for new members, once more from the start. -->
			<li class="setting" data-tour="retake">
				<span>{t.tour.label}</span>
				<button class="btn small secondary" onclick={startTour}><Icon name="sparkle" size={14} />{t.tour.retake}</button>
			</li>
		</ul>
	</section>

	{#if data.member && !parentOnly}
		<section>
			<h2 class="ui-label">{groups.practice}</h2>
			<ul class="ui-list">
				<SettingRow href="/ueben/zeit" icon="clock" title={t.practice.title} state={practice} />
				<!-- Their own look back at a year (#592). -->
				<SettingRow href="/rueckblick" icon="sparkle" title={t.myYear.profileTitle} state={states.year} />
			</ul>
		</section>
	{/if}

	<section>
		<h2 class="ui-label">{groups.account}</h2>
		<ul class="ui-list">
			<SettingRow href="/profil/daten" icon="download" title={t.myData.title} state={states.data} />
			{#if data.member}
				<SettingRow href="/profil/anmeldung" icon="shield" title={t.profileAreas.sections.signIn} state={data.password ? (data.password.has ? states.password : states.noPassword) : ''} />
			{/if}
		</ul>

		<div class="ui-list" id="konten">
			<form class="setting" method="POST" action="/auth/logout">
				<span>{t.auth.signedInAs(data.email)}</span>
				<button class="logout"><Icon name="logout" size={16} />{t.auth.logout}</button>
			</form>
			<!-- Other accounts kept on this device: seldom needed, so plain rows at the very end. -->
			{#each others as account (account.email)}
				<div class="setting">
					<span>
						{account.name}
						<small>{account.email}</small>
					</span>
					<div class="ui-actions">
						<form method="POST" action="/auth/konto">
							<input type="hidden" name="email" value={account.email} />
							<button name="aktion" value="wechseln">{t.auth.accounts.switchTo}</button>
						</form>
						<form method="POST" action="/auth/konto" onsubmit={(event) => confirm(t.auth.accounts.forgetConfirm(account.name)) || event.preventDefault()}>
							<input type="hidden" name="email" value={account.email} />
							<button name="aktion" value="vergessen">{t.auth.accounts.forget}</button>
						</form>
					</div>
				</div>
			{/each}
			{#if data.accounts}
				<form class="setting" method="POST" action="/auth/konto">
					<span>{others.length ? t.auth.accounts.title : t.auth.accounts.lead}</span>
					<button class="logout" name="aktion" value="hinzufuegen"><Icon name="plus" size={16} />{t.auth.accounts.add}</button>
				</form>
			{/if}
		</div>
	</section>
</div>

<style>
	.stack {
		display: grid;
		gap: var(--space-5);
		max-width: 640px;
	}

	#konten {
		margin-top: var(--space-3);
	}

	.account {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) var(--space-4);
	}

	.who {
		display: grid;
		flex: 1;
		min-width: 0;
	}

	.who strong {
		font-size: var(--text-lg);
	}

	.who span {
		overflow: hidden;
		color: var(--text-muted);
		font-size: var(--text-sm);
		text-overflow: ellipsis;
	}

	.setting {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		min-height: 60px;
		padding: var(--space-3) var(--space-4);
	}

	.setting > span {
		display: grid;
		flex: 1;
		gap: 2px;
		min-width: min(100%, 220px);
	}

	.setting small {
		font-size: var(--text-xs);
	}

	.setting + .setting {
		border-top: 1px solid var(--hairline);
	}

	.setting span {
		overflow-wrap: anywhere;
	}

	form.setting span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.logout {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 36px;
		padding: 0 var(--space-3);
		border: 0;
		border-radius: var(--radius-control);
		background: color-mix(in oklab, var(--danger) 10%, transparent);
		color: var(--danger);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}

	@media (max-width: 480px) {
		.account .btn {
			width: 100%;
		}
	}
</style>
