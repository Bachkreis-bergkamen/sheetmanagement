<script lang="ts">
	import { arriving } from '#lib/arriving.svelte.ts';
	import { TARGETS } from '#lib/vitals/vitals.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { Check } from '#lib/server/status/check.ts';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import { REPOSITORY, versionLabel, versionUrl } from '#lib/version.ts';

	let { data, form } = $props();

	// Each check arrives on its own (#634), so a slow answer from Google doesn't hold up the page.
	const LABELS = {
		account: t.status.account,
		drive: t.status.drive,
		calendar: t.status.calendar,
		data: t.status.sheet,
		signIn: t.status.signIn,
		look: t.status.look,
		jobs: t.status.jobs,
		store: t.status.store,
		copy: t.outsideCopy.title,
		errors: t.status.errors,
		push: t.status.push,
		mail: t.email.status,
		version: t.status.version
	};
	type Key = keyof typeof LABELS;
	const checks = (Object.keys(LABELS) as Key[]).map((key) => ({ key, label: LABELS[key], id: key === 'errors' ? 'fehler' : undefined, arrived: arriving<Check>(() => data.checks[key]) }));
	const rows = $derived(checks.flatMap(({ key, label, id, arrived }) => (arrived.value ? [{ key, label, id, check: arrived.value }] : [])));
	const waiting = $derived(checks.filter(({ arrived }) => !arrived.value).map(({ label }) => label));
	// The error notice links to its row (#fehler), which may come after the page.
	let jumped = false;
	$effect(() => {
		if (jumped || !rows.some(({ id }) => id && location.hash === `#${id}`)) return;
		jumped = true;
		document.getElementById(location.hash.slice(1))?.scrollIntoView();
	});
	const driveFine = $derived(rows.some(({ key, check }) => key === 'drive' && check.state === 'ok'));

	/** A check that works but still has something to say needs a look too, and so does a log that isn't empty. */
	const isFine = ({ check, id }: (typeof rows)[number]) => check.state === 'ok' && !check.problem && (id !== 'fehler' || check.pill === '0');
	const URGENCY = { error: 0, ok: 1, missing: 2 };
	/** Broken first, not set up last. */
	const attention = $derived(rows.filter((row) => !isFine(row)).sort((a, b) => URGENCY[a.check.state] - URGENCY[b.check.state]));
	const fine = $derived(rows.filter(isFine));

	// Back from Google's consent page (#123), or after disconnecting.
	const mailResults: Record<string, string> = {
		verbunden: t.email.connectedNow,
		erlaubnis: t.email.noScope,
		recht: t.email.wrongUser,
		abgebrochen: t.email.connectFailed,
		abgelaufen: t.email.connectFailed,
		fehler: t.email.connectFailed
	};
	const driveResults: Record<string, string> = {
		verbunden: t.driveAccount.connectedNow,
		erlaubnis: t.driveAccount.noScope,
		recht: t.driveAccount.wrongUser,
		abgebrochen: t.driveAccount.connectFailed,
		abgelaufen: t.driveAccount.connectFailed,
		fehler: t.driveAccount.connectFailed
	};
	const driveResult = $derived(
		form && 'driveDisconnected' in form ? t.driveAccount.disconnectedNow : data.drive?.result ? driveResults[data.drive.result] : ''
	);
	const mailResult = $derived(form && 'mailDisconnected' in form ? t.email.disconnectedNow : data.mail.result ? mailResults[data.mail.result] : '');

	const icons: Record<string, IconName> = { ok: 'check', error: 'alert', missing: 'minus' };
	// One row per page, a column per role, most opened first (#185).
	const pageRows = $derived.by(() => {
		const rows = new Map<string, { route: string; mitglied: number; verwaltung: number; gast: number }>();
		for (const count of data.pages ?? []) {
			const row = rows.get(count.route) ?? { route: count.route, mitglied: 0, verwaltung: 0, gast: 0 };
			row[count.role] += count.views;
			rows.set(count.route, row);
		}
		return [...rows.values()].sort((a, b) => b.mitglied + b.verwaltung + b.gast - (a.mitglied + a.verwaltung + a.gast));
	});
	const hasGuests = $derived(pageRows.some((row) => row.gast > 0));
	const missingExtras = $derived(data.extras.filter((extra) => extra.state !== 'on'));
	const setUpExtras = $derived(data.extras.filter((extra) => extra.state === 'on').map((extra) => t.status.extraNames[extra.key]));
</script>

<Title title={t.status.title} />
<PageHeader title={t.status.title} lead={t.status.lead} />

<!-- What needs a look comes first; everything that works is one line until opened. -->
{#snippet checkRow({ label, check, id }: (typeof rows)[number])}
	<li class="check {check.state}" {id}>
		<span class="icon"><Icon name={icons[check.state]} size={18} /></span>
		<div class="body">
			<div class="head">
				<strong>{label}</strong>
				<span class="pill">{check.pill ?? t.status[check.state]}</span>
			</div>
			{#each check.details as detail (detail)}<p>{detail}</p>{/each}
			{#if check.problem}<p class="problem">{check.problem}</p>{/if}
			{#if check.hint}<p class="hint">{check.hint}</p>{/if}
			{#if id === 'fehler' && data.canAct && check.pill && check.pill !== '0'}
				<form method="POST" action="?/clearErrors">
					<button class="button secondary" type="submit">{t.status.errorsClear}</button>
				</form>
			{/if}
			{#if check.link}
				<a class="link external" href={check.link.href} target="_blank" rel="noopener noreferrer">{check.link.label}<Icon name="external" size={14} /></a>
			{/if}
		</div>
	</li>
{/snippet}

{#if attention.length}
	<ul class="checks">
		{#each attention as row (row.label)}{@render checkRow(row)}{/each}
	</ul>
{/if}
{#if waiting.length}
	<p class="waiting">{t.status.waiting(waiting.join(', '))}</p>
{/if}
{#if fine.length}
	<details class="ui-card ui-disclosure fold fine">
		<summary><span class="icon small"><Icon name="check" size={16} /></span>{attention.length || waiting.length ? t.status.fine(fine.length) : t.status.allFine}</summary>
		<ul class="checks">
			{#each fine as row (row.label)}{@render checkRow(row)}{/each}
		</ul>
	</details>
{/if}

{#if data.mail.canConnect}
	<!-- The account that sends email (#123): connected through Google's consent page, as an admin. -->
	<div class="actions mail">
		<a class="button" class:secondary={data.mail.connected} href="/auth/login?zweck=mail" data-sveltekit-reload>
			<Icon name="mail" size={16} />
			{t.email.connect}
		</a>
		{#if data.mail.connected}
			<form method="POST" action="?/disconnectMail" onsubmit={(event) => confirm(t.email.confirmDisconnect) || event.preventDefault()}>
				<button class="button secondary" type="submit">{t.email.disconnect}</button>
			</form>
		{/if}
	</div>
{/if}
{#if form && 'errorsCleared' in form}
	<p class="result" role="status">{t.status.errorsCleared}</p>
{/if}
{#if mailResult}
	<p class="result" class:problem={data.mail.result !== null && data.mail.result !== 'verbunden' && !(form && 'mailDisconnected' in form)} role="status">{mailResult}</p>
{/if}

{#if data.drive}
	<!-- The account new uploads belong to (#193): the service account has no storage of its own. -->
	<section class="drive-account">
		<p class="hint">{data.drive.account ? t.driveAccount.connected(data.drive.account.email) : t.driveAccount.lead}</p>
		<div class="actions mail">
			<a class="button" class:secondary={!!data.drive.account} href="/auth/login?zweck=drive" data-sveltekit-reload>
				<Icon name="folder" size={16} />
				{t.driveAccount.connect}
			</a>
			{#if data.drive.account && data.canAct}
				<form method="POST" action="?/disconnectDrive" onsubmit={(event) => confirm(t.driveAccount.confirmDisconnect) || event.preventDefault()}>
					<button class="button secondary" type="submit">{t.driveAccount.disconnect}</button>
				</form>
			{/if}
		</div>
		{#if driveResult}
			<p class="result" class:problem={data.drive.result !== null && data.drive.result !== 'verbunden' && !(form && 'driveDisconnected' in form)} role="status">{driveResult}</p>
		{/if}
	</section>
{/if}

<!-- Optional services this deployment doesn't have yet, each with its part of the guide. -->
<details class="ui-card ui-disclosure fold extras">
	<summary><h2>{t.status.extras}</h2>{#if missingExtras.length}<span class="n">{t.status.extrasMissing(missingExtras.length)}</span>{/if}</summary>
	{#if missingExtras.length}
		<p class="hint">{t.status.extrasLead}</p>
		<ul>
			{#each missingExtras as extra (extra.key)}
				<li>
					<div class="head">
						<strong>{t.status.extraNames[extra.key]}</strong>
						{#if extra.state === 'planned'}<span class="pill">{t.status.extraPlanned}</span>{/if}
					</div>
					<p>{t.status.extraWhat[extra.key]}</p>
					<a class="link" href={extra.guide} target="_blank" rel="noopener">{t.status.extraGuide}<Icon name="external" size={14} /></a>
				</li>
			{/each}
		</ul>
	{:else}
		<p>{t.status.extrasAllOn}</p>
	{/if}
	{#if setUpExtras.length}<p class="hint">{t.status.extrasOn(setUpExtras.join(', '))}</p>{/if}
</details>

<!-- The page audit (#185): which pages are opened, by whom as a role, never by name. -->
{#if data.pages}
	<details class="ui-card ui-disclosure fold pages">
		<summary><h2>{t.status.pages.title}</h2></summary>
		<p class="hint">{t.status.pages.lead}</p>
		{#if pageRows.length}
			<div class="table-wrap">
				<table>
					<thead>
						<tr><th scope="col">{t.status.pages.route}</th><th scope="col">{t.status.pages.roles.mitglied}</th><th scope="col">{t.status.pages.roles.verwaltung}</th>{#if hasGuests}<th scope="col">{t.status.pages.roles.gast}</th>{/if}</tr>
					</thead>
					<tbody>
						{#each pageRows as row (row.route)}
							<tr><th scope="row"><code>{row.route}</code></th><td>{row.mitglied}</td><td>{row.verwaltung}</td>{#if hasGuests}<td>{row.gast}</td>{/if}</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p>{t.status.pages.none}</p>
		{/if}
	</details>
{/if}

<!-- Field speed (#187): p75 per route and kind of device, red where it misses the target. -->
{#if data.vitals}
	<details class="ui-card ui-disclosure fold pages">
		<summary><h2>{t.status.vitals.title}</h2></summary>
		<p class="hint">{t.status.vitals.lead}</p>
		{#if data.vitals.length}
			<div class="table-wrap">
				<table>
					<thead>
						<tr>
							<th scope="col">{t.status.pages.route}</th>
							<th scope="col">{t.status.vitals.device}</th>
							<th scope="col">{t.status.vitals.loads}</th>
							<th scope="col"><abbr title={t.status.vitals.names.lcp}>LCP</abbr></th>
							<th scope="col"><abbr title={t.status.vitals.names.inp}>INP</abbr></th>
							<th scope="col"><abbr title={t.status.vitals.names.ttfb}>TTFB</abbr></th>
								<th scope="col"><abbr title={t.status.vitals.names.server}>Server</abbr></th>
						</tr>
					</thead>
					<tbody>
						{#each data.vitals as row (row.route + row.device)}
							<tr>
								<th scope="row"><code>{row.route}</code></th>
								<td>{t.status.vitals.devices[row.device]}</td>
								<td>{row.loads}</td>
								{#each ['lcp', 'inp', 'ttfb', 'server'] as const as metric (metric)}
									{@const value = row[metric]}
									{@const target = TARGETS[metric]}
									<td class:miss={value !== null && target !== undefined && value > target}>{value === null ? '–' : t.status.vitals.atMost(value)}</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p>{t.status.vitals.none}</p>
		{/if}
	</details>
{/if}

<!-- Every job runs by itself; by hand only to try one, e.g. after a deploy (#160). -->
{#if data.canAct}
	<details class="ui-card ui-disclosure fold" open={!!form?.job || undefined}>
		<summary><h2>{t.status.runJobs}</h2></summary>
		<div class="jobs">
			{#each data.jobs as job (job)}
				<form method="POST" action="?/runJob">
					<input type="hidden" name="job" value={job} />
					<button class="btn ghost small" type="submit"><Icon name="refresh" size={14} />{t.status.runJob(t.status.jobNames[job])}</button>
				</form>
			{/each}
		</div>
		{#if form?.job}
			<p class="result" class:problem={!form.ok} role="status">{t.status.jobNames[form.job]}: {form.summary}</p>
		{/if}
	</details>
{/if}

<div class="actions last">
	{#if driveFine && data.canAct}
		<form method="POST" action="?/refresh">
			<button class="button" type="submit">
				<Icon name="refresh" size={16} />
				{t.status.refresh}
			</button>
		</form>
	{/if}
	<a class="link" href="/einstellungen/daten">{t.status.setupData}</a>
	<a class="link" href="{REPOSITORY}/blob/main/docs/setup-google.md">{t.status.setupGuide}</a>
</div>
<p class="version">
	<a href={versionUrl()} target="_blank" rel="noopener noreferrer">{t.nav.appName} {versionLabel()}</a>
</p>

<style>
	/* What's rarely needed: one line each, below each other. */
	.fold {
		margin-top: var(--space-3);
	}

	.fold h2 {
		margin: 0;
		font-size: var(--text-base);
	}

	.fold > .hint {
		margin-bottom: var(--space-3);
	}

	.waiting {
		margin: var(--space-3) 0 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.fine {
		--state: var(--ok);
	}

	.fine .checks {
		margin: var(--space-2) 0 0;
	}

	.icon.small {
		width: 26px;
		height: 26px;
	}

	.n {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.table-wrap {
		overflow-x: auto;
	}

	/* Slower than the target of #187. */
	td.miss {
		color: var(--danger);
		font-weight: 600;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	th,
	td {
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--hairline);
		text-align: right;
	}

	th[scope='row'],
	thead th:first-child {
		text-align: left;
		font-weight: 500;
	}

	.extras {
		/* The pill's colour: neutral, it's not an error. */
		--state: var(--text-muted);
	}

	.extras ul {
		display: grid;
		gap: var(--space-2);
		margin: 0 0 var(--space-3);
		padding: 0;
		list-style: none;
	}

	.extras li {
		display: grid;
		gap: var(--space-1);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-control);
		background: var(--surface);
	}

	.extras li p {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.extras .link {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		justify-self: start;
		font-size: var(--text-sm);
	}

	.version {
		margin-top: var(--space-5);
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.version a {
		color: inherit;
	}

	.link.external {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		justify-self: start;
		font-size: var(--text-sm);
	}

	.checks {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.check {
		--state: var(--text-muted);
		display: flex;
		gap: var(--space-4);
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		background: var(--surface);
	}

	.check.ok {
		--state: var(--ok);
	}

	.check.error {
		--state: var(--danger);
	}

	.icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: var(--radius-pill);
		color: var(--state);
		background: color-mix(in oklab, var(--state) 14%, transparent);
	}

	.body {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.pill {
		padding: 1px var(--space-2);
		border-radius: var(--radius-pill);
		font-size: var(--text-2xs);
		font-weight: 600;
		color: var(--state);
		background: color-mix(in oklab, var(--state) 12%, transparent);
	}

	p {
		color: var(--text-muted);
		font-size: var(--text-md);
		overflow-wrap: anywhere;
	}

	.problem {
		color: var(--text);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-4);
	}

	.button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-4);
		border-radius: var(--radius-pill);
		background: var(--accent);
		color: var(--accent-contrast);
		font-weight: 600;
	}

	.button.secondary {
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.actions.last {
		margin-top: var(--space-5);
	}

	.result {
		margin-top: var(--space-4);
	}

	.actions.mail {
		margin-top: var(--space-4);
	}

	.link {
		color: var(--accent);
		font-weight: 500;
	}
</style>
