<script lang="ts">
	import { startVitals, vitalsNavigated } from '#lib/vitals/collect.ts';
	import { sendPending } from '#lib/offline/marks.ts';
	import { sendQueuedPractice } from '#lib/offline/practice-queue.ts';
	import { loadPendingAnswers, sendQueuedAnswers } from '#lib/offline/answers.svelte.ts';
	import { atOncePage } from '#lib/offline/patience.ts';
	import '../app.css';
	import { afterNavigate, invalidateAll, onNavigate } from '$app/navigation';
	import { untrack } from 'svelte';
	import { navigating, page } from '$app/state';
	import { DEFAULT_LOGO, shownLogo } from '#lib/branding.ts';
	import { config, useInstrumentOverrides } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import DemoBanner from '#lib/components/DemoBanner.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import SeasonMark from '#lib/components/SeasonMark.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import QuickSearch, { loadIndex } from '#lib/components/QuickSearch.svelte';
	import NavMenu from '#lib/components/NavMenu.svelte';
	import Toast from '#lib/components/Toast.svelte';
	import Tour from '#lib/components/Tour.svelte';
	import UpdateNotice from '#lib/components/UpdateNotice.svelte';
	import WorkspaceTabs from '#lib/components/WorkspaceTabs.svelte';
	import { currentItem, inOrganiserArea, menuGroups, ORGANISER_HUB, primaryNav, workspaceOf } from '#lib/nav.ts';
	import { orchestraLinks, safeLink } from '#lib/links.ts';
	import { versionLabel } from '#lib/version.ts';
	import { watchInstall } from '#lib/install/state.svelte.ts';

	let { data, children } = $props();

	// The orchestra's own instrument labels (#143), before any page reads the instruments.
	// svelte-ignore state_referenced_locally
	useInstrumentOverrides(data.instruments);
	$effect.pre(() => useInstrumentOverrides(data.instruments));

	const groups = $derived(data.groups);
	const nav = $derived(primaryNav(groups));
	const path = $derived(page.url.pathname);
	/** What makes a new page: the address. In the random mode the viewer stays from part to part, and full screen with it. */
	const inRandomMode = (url: { searchParams: { has(name: string): boolean } } | undefined, route: string | null | undefined) => route === '/ueben/[id]' && !!url?.searchParams.has('zufall');
	const pageKey = $derived(inRandomMode(page.url, page.route.id) ? 'random-mode' : path);
	// The practice tools' own window (#410): the tools alone, without the app's bars.
	const bare = $derived(page.route.id === '/ueben/[id]/werkzeuge');
	// Someone answering a poll or helping out with their personal link has no use for the menu: it only leads to the sign-in.
	const guest = $derived(page.route.id === '/antwort/umfrage/[token]' || page.route.id === '/aushilfe/[token]');
	// Signing in: black like the top of the website, which links here (#629).
	const front = $derived(!!page.route.id && (page.route.id === '/anmelden' || /^\/auth\/(passwort|einladung|link)(\/|$)/.test(page.route.id)));
	// The practice viewer gets the whole width: two pages side by side, and room beside a page for the tools (#410).
	const wide = $derived(page.route.id === '/ueben/[id]' || (page.route.id === '/ueben/eigene' && page.url.searchParams.has('stueck')));
	// The live editor shows the website beside its form.
	const roomy = $derived(page.route.id === '/website');
	// The most specific entry counts: "Angaben ergänzen" lights up "Mehr", not "Archiv".
	const current = $derived(currentItem(groups, path)?.item.href);
	// The organisers' pages light up their area, "Verwaltung" (#185).
	const organising = $derived(inOrganiserArea(groups, path));
	const isCurrent = (href: string) => (href === '/' ? path === '/' : href === ORGANISER_HUB ? organising : !organising && href === current);
	// "Mehr" is highlighted on the pages only it links to.
	const inMore = $derived(!!current && !organising && !nav.some((item) => item.href === current));
	const menu = $derived(menuGroups(groups));
	const workspace = $derived(workspaceOf(groups, path));
	let menuOpen = $state(false);
	let searching = $state(false);
	// The shortcut as the keyboard says it: ⌘K on a Mac, Strg K elsewhere.
	let mac = $state(false);
	$effect(() => {
		mac = /Mac|iPhone|iPad/.test(navigator.platform);
	});

	const links = $derived(orchestraLinks(data.links));
	const sourceUrl = safeLink(config.sourceUrl ?? '');

	afterNavigate(({ to }) => {
		menuOpen = false;
		// How often each page is opened, for the page audit (#185): the route pattern only
		// ("/stuecke/[id]"), counted per day and role on the server, never per person.
		// On the first load the navigation may not carry the route yet; the page state does.
		const route = to?.route.id ?? page.route.id;
		if (route && navigator.onLine) navigator.sendBeacon?.('/api/seitenaufruf', route);
		// How fast it was on this device (#187): started on the first page, sent when the route changes.
		if (route) {
			startVitals(route);
			vitalsNavigated(route);
		}
	});

	// Whether the app is on the home screen, and the browser's own install dialog where it has one (#279).
	$effect(() => watchInstall());

	// Buttons and forms work from here on; the end-to-end tests wait for it (#142).
	$effect(() => {
		document.documentElement.dataset.app = 'ready';
	});

	// The music table and the pieces' pages kept offline for a signed-in member (#62); the worker
	// does it at most once a day, and not on a connection that saves data.
	$effect(() => {
		if (!data.features.offline || data.auth !== 'on' || !data.user || data.parent === 'only' || !('serviceWorker' in navigator)) return;
		if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
		// Not while the page itself loads: a little later, when the device is idle (#303).
		const later = setTimeout(() => {
			navigator.serviceWorker.ready.then((registration) => registration.active?.postMessage('warm')).catch(() => {});
		}, 15_000);
		return () => clearTimeout(later);
	});

	// The start page, "Meine Noten" and a piece's page may come from the device at once (#187): once
	// the fresh one is there, its data is loaded again, so dates, answers and parts are today's.
	// Asked once, for the page opened; not when the member has moved on meanwhile.
	$effect(() => {
		const worker = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;
		const opened = untrack(() => page.url.pathname);
		if (!worker || !atOncePage(opened)) return;
		const channel = new MessageChannel();
		const quiet = setTimeout(() => channel.port1.close(), 30_000);
		channel.port1.onmessage = (event) => {
			clearTimeout(quiet);
			channel.port1.close();
			if (event.data === true && page.url.pathname === opened) void invalidateAll();
		};
		worker.postMessage({ type: 'fresh?' }, [channel.port2]);
	});

	// Pen marks drawn without a connection go to the server once the device is online again, on any page.
	$effect(() => {
		if (data.auth !== 'on' || !data.user) return;
		const account = data.user.email;
		// Practice time kept on the device goes along (#304).
		const send = () => void Promise.all([sendPending(), sendQueuedPractice(account)]);
		send();
		addEventListener('online', send);
		return () => removeEventListener('online', send);
	});

	// "Bist du dabei?" answered without a connection (#191): sent once online, or when the app comes
	// back to the front; the pages then show the answer as saved.
	$effect(() => {
		const account = data.auth === 'on' && data.user ? data.user.email : '';
		loadPendingAnswers(account);
		if (!account) return;
		const send = () => {
			if (document.visibilityState === 'visible') void sendQueuedAnswers(account).then((saved) => (saved ? invalidateAll() : undefined));
		};
		send();
		addEventListener('online', send);
		document.addEventListener('visibilitychange', send);
		return () => {
			removeEventListener('online', send);
			document.removeEventListener('visibilitychange', send);
		};
	});

	// Pages cross-fade like in an app (#129): the browser animates between the old and the new
	// page once its data is there, header and tab bar stay put. Without View Transitions the
	// new page fades in (see .page). Filters and forms on the same page don't animate.
	// A hidden tab (phone locked, app in the background) has nothing to animate: the browser would
	// abort the transition and reject its `ready` promise with an InvalidStateError, which then
	// landed in the error log. So skip it there, and swallow the rejection when it aborts anyway.
	onNavigate((navigation) => {
		if (!document.startViewTransition || document.hidden || navigation.from?.url.pathname === navigation.to?.url.pathname) return;
		if (inRandomMode(navigation.from?.url, navigation.from?.route.id) && inRandomMode(navigation.to?.url, navigation.to?.route.id)) return;
		return new Promise((resolve) => {
			const transition = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
			transition.ready.catch(() => {});
			// If the browser skips the transition before running the callback, don't hold up the navigation.
			transition.updateCallbackDone.catch(() => {}).finally(() => resolve());
			transition.finished.catch(() => {});
		});
	});

	// Offline in the rehearsal hall (#62): pages come from the service worker's cache, so say so.
	let online = $state(true);
	$effect(() => {
		const update = () => (online = navigator.onLine);
		update();
		addEventListener('online', update);
		addEventListener('offline', update);
		return () => {
			removeEventListener('online', update);
			removeEventListener('offline', update);
		};
	});

	// A thin bar while the next page loads. Shown only after a moment, so quick
	// navigations don't flicker; a slow Google answer no longer looks like a dead click.
	let loading = $state(false);
	$effect(() => {
		if (!navigating.to) {
			loading = false;
			return;
		}
		const timer = setTimeout(() => (loading = true), 150);
		return () => clearTimeout(timer);
	});
</script>

<svelte:head>
	<meta name="theme-color" content={data.brand.colour} />
	{#if data.logo !== shownLogo(DEFAULT_LOGO)}<link rel="icon" href={data.logo} />{/if}
	<!-- On :root, so the theme tokens in app.css derive from it. -->
	{@html `<style>${data.brand.style}
	/* The season's drawing at the foot of every page, small and faint (#202). */
	.season-mark {
		display: flex;
		justify-content: center;
		margin-top: var(--space-3);
		color: color-mix(in oklab, var(--accent) 60%, transparent);
	}
</style>`}
</svelte:head>

{#if bare}
	<main id="inhalt" class="bare">{@render children()}</main>
	<Toast />
{:else}
<div class="app" class:front>
	{#if front}
		<div class="stage" aria-hidden="true">{#if data.brand.look === 'bold'}<img src={data.logo} alt="" />{/if}</div>
	{/if}
	<a class="skip no-print" href="#inhalt">{t.nav.skip}</a>
	<!-- Early in the page, so the keyboard reaches the tour's card right after the skip link. -->
	<Tour status={data.tour} account={data.auth === 'on' && !!data.user} name={data.user?.name ?? ''} logo={data.logo} bold={data.brand.look === 'bold'} />
	{#if loading}
		<div class="progress" role="progressbar" aria-label={t.common.loading}></div>
	{/if}
	{#if data.demo}<DemoBanner role={data.demo.role} />{/if}
	{#if !online}<p class="offline no-print" role="status"><Icon name="alert" size={16} />{t.pwa.offline}</p>{/if}
	<header class="topbar">
		<div class="topbar-inner">
			<!-- Named by what it shows (the full name, or the short one on phones), so voice control finds it. -->
			<a href="/" class="brand" title={data.orchestraName}>
				<img class="logo" src={data.logo} alt="" width="40" height="40" />
				<span class="brand-full">{data.orchestraName}</span>
				<span class="brand-short">{data.orchestraShortName} <span class="app-name">{t.nav.appName}</span></span>
			</a>
			{#if data.beta}<span class="beta" title={t.nav.betaNote} aria-label={t.nav.betaNote}>{t.nav.beta}</span>{/if}

			{#if !guest}
			<nav class="nav-desktop" aria-label={t.nav.main}>
				{#each nav as item (item.href)}
					<a href={item.href} class:active={isCurrent(item.href)} aria-current={isCurrent(item.href) ? 'page' : undefined} data-tour={item.href}>
						{item.label}
					</a>
				{/each}
				<button
					class="more"
					class:active={inMore || menuOpen}
					aria-expanded={menuOpen}
					aria-controls="nav-menu"
					data-tour="more"
					onclick={() => (menuOpen = !menuOpen)}
				>
					{t.nav.more}<Icon name="down" size={16} />
				</button>
			</nav>

			<!-- The quick search finds pieces and pages a parent account can't open. -->
			{#if groups.length && data.parent !== 'only'}
				<button class="search" onclick={() => (searching = true)} onpointerenter={loadIndex} onfocus={loadIndex} data-shortcut={mac ? '⌘K' : t.quickSearch.shortcut}>
					<Icon name="search" size={18} /><span class="search-label">{t.quickSearch.open}</span>
				</button>
			{/if}

			<!-- Signing out and the colour scheme live in "Mehr" and on the profile. -->
			{#if data.user}
				<a
					class="avatar"
					href="/profil"
					class:active={path === '/profil' || path.startsWith('/profil/')}
					title="{t.profile.title} · {t.auth.signedInAs(data.user.email)}"
					aria-label={t.profile.title}
				>
					<Avatar name={data.user.name} instrument={data.user.instrument} size={34} />
				</a>
			{/if}
			{/if}
		</div>
	</header>

	<main id="inhalt" tabindex="-1" class:wide class:roomy>
		<!-- Outside the page's animation: the tabs stay put while switching between the workspace's pages. -->
		{#if workspace}<WorkspaceTabs group={workspace} {current} counts={data.counts} />{/if}
		{#key pageKey}
			<div class="page">
				{@render children()}
			</div>
		{/key}
		<footer class="footer no-print">
			{#if links.length || data.website}
				<ul class="links" aria-label={t.footer.links}>
					{#if data.website}
						<li><a href={data.website}><Icon name="globe" size={18} /><span>{t.footer.website}</span></a></li>
					{/if}
					{#each links as link (link.url)}
						<li>
							<a href={link.url} target="_blank" rel="noopener noreferrer" title={link.label}>
								<Icon name={link.icon} size={18} /><span>{link.label}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
			<div class="legal">
				<a href="/datenschutz">{t.legalPage.links.privacy}</a>
				<a href="/nutzungsbedingungen">{t.legalPage.links.terms}</a>
			</div>
			{#if sourceUrl}
				<p class="source">
					{t.nav.appName} {versionLabel()} · <a href={sourceUrl} target="_blank" rel="noopener noreferrer">{t.footer.source}</a>
				</p>
			{/if}
			<span class="season-mark"><SeasonMark variant="pair" size={22} /></span>
		</footer>
	</main>

	{#if !guest}
	<nav class="tabbar" aria-label={t.nav.main}>
		{#each nav as item (item.href)}
			<a href={item.href} class:active={isCurrent(item.href)} aria-current={isCurrent(item.href) ? 'page' : undefined} data-tour={item.href}>
				<span class="pill"><Icon name={item.icon} size={22} fill={isCurrent(item.href)} /></span>
				<span class="label">{item.label}</span>
			</a>
		{/each}
		<button class:active={inMore || menuOpen} aria-expanded={menuOpen} aria-controls="nav-menu" data-tour="more" onclick={() => (menuOpen = !menuOpen)}>
			<span class="pill"><Icon name="menu" size={22} fill={inMore || menuOpen} /></span>
			<span class="label">{t.nav.more}</span>
		</button>
	</nav>

	{/if}
	<NavMenu groups={menu} current={organising ? ORGANISER_HUB : current} user={data.user ?? null} website={data.website} bind:open={menuOpen} />
	{#if groups.length}<QuickSearch {groups} bind:open={searching} />{/if}
	<Toast />
	<UpdateNotice />
</div>
{/if}

<style>
	/* For keyboards: the first Tab shows it, Enter skips the navigation. */
	.skip {
		position: fixed;
		top: var(--space-2);
		left: var(--space-2);
		z-index: 80;
		padding: var(--space-2) var(--space-4);
		border-radius: var(--radius-pill);
		background: var(--accent);
		color: var(--accent-contrast);
		font-weight: 650;
		transform: translateY(-200%);
		transition: transform var(--fast) var(--ease);
	}

	.skip:focus {
		transform: none;
	}

	main:focus {
		outline: none;
	}

	.offline {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-4);
		background: color-mix(in oklab, var(--warn) 16%, var(--surface));
		font-size: var(--text-sm);
		text-align: center;
	}

	.progress {
		position: fixed;
		top: 0;
		left: 0;
		z-index: 70;
		width: 100%;
		height: 3px;
		background: var(--accent);
		transform-origin: left;
		animation: progress 8s cubic-bezier(0.1, 0.7, 0.2, 1) forwards;
	}
	@keyframes progress {
		from {
			transform: scaleX(0.05);
		}
		to {
			transform: scaleX(0.92);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.progress {
			animation: none;
			transform: scaleX(0.6);
		}
	}

	.app {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}

	/* The bars and the footer take the dark scheme's colours; the card between them keeps the page's own. */
	.front > .topbar,
	.front > :global(.demo),
	.front > .tabbar,
	.front > main > .footer {
		--accent: var(--accent-dark, var(--brand));
		--accent-soft: color-mix(in oklab, var(--brand) 16%, transparent);
		--bg: #0b0b0a;
		--surface: #161513;
		--surface-2: #201e1b;
		--border: #2c2924;
		--hairline: var(--border);
		--text: #f2eee4;
		--text-muted: #a9a293;
		color: var(--text);
		color-scheme: dark;
	}

	.front > .topbar .beta {
		--warn: #c98a2c;
	}

	.stage {
		position: fixed;
		inset: 0;
		z-index: -1;
		overflow: hidden;
		background: #0b0b0a;
	}

	/* The round emblem huge behind the card, like behind the website's titles. */
	.stage img {
		position: absolute;
		top: 50%;
		left: 50%;
		width: max(110vmin, 760px);
		max-width: none;
		translate: -50% -50%;
		opacity: 0.14;
	}

	.topbar {
		position: sticky;
		top: 0;
		z-index: 10;
		view-transition-name: topbar;
		height: var(--header-height);
		/* Nearly solid: its links, the current one too, stay readable over a concert's black band. */
		background: color-mix(in oklab, var(--bg) 97%, transparent);
		backdrop-filter: saturate(1.6) blur(20px);
		-webkit-backdrop-filter: saturate(1.6) blur(20px);
		border-bottom: 1px solid var(--hairline);
	}

	.topbar-inner {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		max-width: var(--content-width);
		height: 100%;
		margin: 0 auto;
		padding: 0 var(--space-4);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		font-weight: 650;
		min-width: 0;
	}

	.brand-full {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.brand-short {
		display: none;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* Every page of the live app says it's a preview, until RELEASE is set. */
	.beta {
		flex: none;
		padding: 3px 10px;
		border-radius: var(--radius-pill);
		background: var(--warn);
		color: var(--surface);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		line-height: 1.4;
		cursor: help;
	}

	.app-name {
		color: var(--accent);
		font-weight: 500;
	}

	.logo {
		flex: none;
		width: 36px;
		height: 36px;
	}

	.nav-desktop {
		display: flex;
		gap: var(--space-1);
		margin-left: auto;
	}

	.nav-desktop a,
	.nav-desktop .more {
		padding: var(--space-2) var(--space-3);
		white-space: nowrap;
		border-radius: var(--radius-pill);
		color: var(--text-muted);
		font-size: var(--text-md);
		font-weight: 500;
		transition:
			color var(--fast) var(--ease),
			background var(--fast) var(--ease);
	}

	.nav-desktop .more {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		border: 0;
		background: none;
		font: inherit;
		cursor: pointer;
	}

	.nav-desktop a:hover,
	.nav-desktop .more:hover {
		color: var(--text);
		background: var(--surface-2);
	}

	.nav-desktop a.active,
	.nav-desktop .more.active {
		color: var(--accent);
		background: var(--accent-soft);
	}

	/* Looks like a field on wide screens, so it's clear you can type; an icon on narrow ones. */
	.search {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		flex: none;
		height: 36px;
		margin-left: var(--space-2);
		padding: 0 6px 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--surface);
		color: var(--text-muted);
		font: inherit;
		font-size: var(--text-sm);
		cursor: pointer;
		transition:
			border-color var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	.search:hover {
		border-color: color-mix(in oklab, var(--accent) 50%, var(--border));
		color: var(--text);
	}

	/* Decoration only: the button is called "Suchen", the shortcut isn't part of its name. */
	.search::after {
		content: attr(data-shortcut) / '';
		padding: 1px 6px;
		border-radius: var(--radius-pill);
		background: var(--bg);
		font: inherit;
		font-size: var(--text-2xs);
		font-weight: 600;
	}

	main {
		flex: 1;
		width: 100%;
		max-width: var(--content-width);
		margin: 0 auto;
		padding: var(--space-6) var(--space-4) var(--space-7);
	}

	main.roomy {
		max-width: 1600px;
	}

	main.wide {
		max-width: none;
	}

	main.bare {
		max-width: none;
		padding: 0;
	}

	.page {
		display: flow-root;
	}

	/* Browsers without View Transitions: the new page fades in. */
	@supports not (view-transition-name: none) {
		.page {
			animation: page-in 0.2s var(--ease);
		}
	}

	@keyframes page-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	.tabbar {
		display: none;
	}

	/* Five menu items and the account leave no room for the name: the logo alone links home.
	   Below 720px the menu moves to the bottom bar and the short name comes back. */
	@media (max-width: 960px) {
		.brand-full {
			display: none;
		}

		.nav-desktop a,
		.nav-desktop .more {
			padding: var(--space-2) 10px;
		}

		.search {
			justify-content: center;
			width: 36px;
			padding: 0;
		}

		.search::after {
			display: none;
		}

		/* Still the button's name, only not shown. */
		.search-label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}

	@media (max-width: 720px) {
		.nav-desktop {
			display: none;
		}

		.search {
			margin-left: auto;
		}

		.topbar-inner {
			justify-content: space-between;
		}

		/* Beside the name, not floating between it and the buttons. */
		.beta {
			margin-right: auto;
			margin-left: calc(-1 * var(--space-2));
		}

		.brand-full {
			display: none;
		}

		.brand-short {
			display: inline;
		}

		main {
			padding-top: var(--space-5);
			padding-bottom: calc(var(--tabbar-height) + var(--space-6) + env(safe-area-inset-bottom));
		}

		/* The practice viewer on a phone: the music gets the screen, the tab bar steps aside;
		   the viewer's own back link leads out, and the header (home, search, profile) stays. */
		main.wide {
			padding-top: var(--space-3);
			padding-bottom: calc(var(--space-6) + env(safe-area-inset-bottom));
		}

		main.wide + .tabbar {
			display: none;
		}

		/* No tab bar there, so what sits above it (toasts, the update notice) comes down to the bottom. */
		:global(:root:has(main.wide)) {
			--tabbar-height: 0px;
		}

		.tabbar {
			position: fixed;
			inset: auto 0 0 0;
			z-index: 10;
			isolation: isolate;
			view-transition-name: tabbar;
			display: grid;
			/* Home, the primary pages and "Mehr": five columns for everyone. */
			grid-auto-flow: column;
			grid-auto-columns: 1fr;
			height: calc(var(--tabbar-height) + env(safe-area-inset-bottom));
			padding-bottom: env(safe-area-inset-bottom);
			background: color-mix(in oklab, var(--bg) 94%, transparent);
			backdrop-filter: saturate(1.6) blur(20px);
			-webkit-backdrop-filter: saturate(1.6) blur(20px);
			border-top: 1px solid var(--hairline);
		}

		.tabbar a,
		.tabbar button {
			min-width: 0;
			border: 0;
			background: none;
			font-family: inherit;
			cursor: pointer;
			display: grid;
			place-items: center;
			align-content: center;
			gap: 2px;
			/* The readable floor, held there with "Schriftgröße" so five labels still fit side by side. */
			font-size: min(var(--text-2xs), 12px);
			font-weight: 500;
			color: var(--text-muted);
			transition:
				color var(--fast) var(--ease),
				transform var(--fast) var(--ease);
		}

		.tabbar a:active,
		.tabbar button:active {
			transform: scale(0.94);
		}

		/* No side padding and a touch tighter: "Meine Noten" fits whole at 375px (#511). Narrower,
		   a label takes a second line rather than losing its end; two lines still fit the bar. */
		.tabbar .label {
			max-width: 100%;
			padding: 0;
			letter-spacing: -0.01em;
			line-height: 1.1;
			text-align: center;
			hyphens: auto;
		}

		/* The current tab's icon sits on a soft pill that grows in, like a native tab bar. */
		.tabbar .pill {
			position: relative;
			display: grid;
			place-items: center;
			width: 56px;
			height: 30px;
		}

		.tabbar .pill::before {
			content: '';
			position: absolute;
			inset: 0;
			z-index: -1;
			border-radius: var(--radius-pill);
			background: var(--accent-soft);
			opacity: 0;
			transform: scaleX(0.5);
			transition:
				opacity var(--fast) var(--ease),
				transform 0.25s var(--ease);
		}

		.tabbar a.active,
		.tabbar button.active {
			color: var(--accent);
		}

		.tabbar a.active .label,
		.tabbar button.active .label {
			font-weight: 650;
		}

		.tabbar .active .pill::before {
			opacity: 1;
			transform: none;
		}
	}
	.footer {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		margin-top: var(--space-7);
		padding-top: var(--space-5);
		border-top: 1px solid var(--hairline);
		font-size: var(--text-xs);
		color: var(--text-muted);
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.links a {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-pill);
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.legal {
		display: flex;
		justify-content: center;
		gap: var(--space-4);
	}

	.footer a {
		color: var(--text-muted);
	}

	.footer a:hover {
		color: var(--accent);
	}

	.avatar {
		display: grid;
		flex: none;
		margin-left: var(--space-1);
		border-radius: var(--radius-pill);
		transition: box-shadow var(--fast) var(--ease);
	}

	.avatar:hover,
	.avatar.active {
		box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--accent);
	}
</style>
