<script lang="ts">
	import { goto } from '$app/navigation';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PracticeScore from '#lib/components/PracticeScore.svelte';
	import RandomMode from '#lib/components/RandomMode.svelte';
	import PracticeTools from '#lib/components/PracticeTools.svelte';
	import Title from '#lib/components/Title.svelte';
	import { showError } from '#lib/forms.svelte.ts';
	import { BEAT_SECONDS, PracticeClock } from '#lib/practice/practice.ts';
	import { ScoreFollower } from '#lib/practice/score-follower.svelte.ts';
	import { outcome, queuePractice, sendQueuedPractice } from '#lib/offline/practice-queue.ts';
	import QuickReport from '#lib/components/QuickReport.svelte';

	/**
	 * The practice viewer: the part page by page (PracticeScore), with the piece's recording,
	 * a metronome and a tuner. With practice time on, a clock counts the time the part is open,
	 * visible and in use (see PracticeClock); every 30 seconds, and when the page is hidden or
	 * left, the counted seconds go to /api/ueben.
	 */
	let { data } = $props();

	/** The bar that follows the recording through the part: the player in the tools and the page share it. */
	const follower = new ScoreFollower();
	$effect.pre(() => follower.open(data.file, data.follows));

	/**
	 * The tools, each a button in the score's toolbar; PracticeScore places their panel beside the
	 * page. Metronome, tuner and drone share one, "Werkzeuge", with a tab each; all stay running.
	 */
	const tools = $derived([
		...(data.recording ? [{ value: 'recording' as const, label: t.practice.recording.title }] : []),
		...(data.section && (data.section.canRecord || data.section.takes.length) ? [{ value: 'takes' as const, label: t.takes.title }] : []),
		{ value: 'tools' as const, label: t.practice.viewer.tools }
	]);

	/**
	 * The tools in a window of their own, which can go to a second screen (#410); one window,
	 * brought forward when it's open already. The panel beside the page closes meanwhile.
	 */
	function popOut() {
		const opened = window.open(`/ueben/${encodeURIComponent(data.file)}/werkzeuge`, 'practice-tools', 'popup,width=380,height=640');
		if (!opened) showError(t.practice.viewer.popOutBlocked);
		else opened.focus();
		return !!opened;
	}
	// Only where a window can go beside the app, with a mouse: on phones and tablets it would replace the page.
	let canPopOut = $state(false);
	$effect(() => {
		canPopOut = matchMedia('(pointer: fine)').matches;
	});

	// The random mode: turning past the last page goes on to the next random part, also in full screen.
	const random = $derived(data.random);
	function pastRandom(step: 1 | -1) {
		const to = step === 1 ? random?.next : random?.previous;
		if (to) void goto(to, { reset: false });
	}

	// The clock: ticks every 5 seconds, reports every 30; only with practice time on.
	type Status = 'counting' | 'idle' | 'paused' | 'full' | 'stopped';
	let status = $state<Status>('counting');
	/** The page shown, and the report about it (#306). */
	let page = $state(1);
	let reporting = $state(false);
	/** Counts on after a pause: the "Noch am Üben?" button. */
	let resume = () => {};
	let today = $state(0);
	$effect(() => {
		today = data.todaySeconds;
		if (!data.counting) return;
		const clock = new PracticeClock(Date.now());
		const account = data.user?.email ?? '';
		const file = data.file;
		let stopped = false;
		const visible = () => document.visibilityState === 'visible';
		// Time kept on this device from an earlier opening goes first.
		if (account) void sendQueuedPractice(account);
		// Time that can't be sent now waits on the device and goes later (#304), not lost.
		const keep = (seconds: number) => account && queuePractice(account, file, seconds);
		const send = (keepalive = false) => {
			const seconds = clock.take();
			if (!seconds || stopped) return;
			today += seconds;
			if (!navigator.onLine) return void keep(seconds);
			fetch('/api/ueben', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ file, seconds }),
				keepalive
			})
				.then((response) => {
					const result = outcome(response.status);
					// Turned off meanwhile (here or on another device), or not a part of their instrument.
					if (result === 'refused') {
						stopped = true;
						status = 'stopped';
					} else if (result === 'retry') keep(seconds);
					else if (account) void sendQueuedPractice(account);
				})
				.catch(() => keep(seconds));
		};
		const update = () => {
			const now = Date.now();
			status = stopped ? 'stopped' : clock.full() ? 'full' : clock.inGrace(now) ? 'idle' : clock.idle(now) ? 'paused' : 'counting';
		};
		const tick = () => {
			clock.tick(Date.now(), visible());
			update();
		};
		// A touch, scroll or key; back from a pause within the grace, the pause counts too (#304).
		const active = () => {
			clock.activity(Date.now());
			update();
		};
		resume = active;
		const hidden = () => {
			tick();
			if (!visible()) send(true);
		};
		const ticker = setInterval(tick, 5000);
		const reporter = setInterval(() => send(), BEAT_SECONDS * 1000);
		const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
		// Capturing, so scrolling the page inside the viewer counts too, not only the window.
		for (const name of events) addEventListener(name, active, { passive: true, capture: true });
		document.addEventListener('visibilitychange', hidden);
		addEventListener('pagehide', hidden);
		return () => {
			tick();
			send(true);
			clearInterval(ticker);
			clearInterval(reporter);
			for (const name of events) removeEventListener(name, active, { capture: true });
			resume = () => {};
			document.removeEventListener('visibilitychange', hidden);
			removeEventListener('pagehide', hidden);
		};
	});

	// The screen stays on while the part is open, where the browser allows it.
	$effect(() => {
		type Lock = { release: () => Promise<void> };
		const wake = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Lock> } }).wakeLock;
		if (!wake) return;
		let lock: Lock | null = null;
		const take = () => {
			if (document.visibilityState === 'visible') wake.request('screen').then((next) => (lock = next), () => {});
		};
		take();
		document.addEventListener('visibilitychange', take);
		return () => {
			document.removeEventListener('visibilitychange', take);
			lock?.release().catch(() => {});
		};
	});
</script>

<Title title={t.practice.viewer.title(data.part, data.piece.title)} />

<div class="head">
	<!-- On a phone the back link and the report button show their icon only (their words stay for screen readers), the clock its minutes. -->
	{#if random}
		<a class="back" href={data.features.drills ? '/ueben' : '/meine-noten'}><Icon name="back" size={18} /><span class="word">{t.randomPiece.end}</span></a>
	{:else}
		<a class="back" href={data.own ? '/meine-noten' : `/stuecke/${encodeURIComponent(data.piece.id)}`}><Icon name="back" size={18} /><span class="word">{data.own ? t.practice.viewer.back : data.piece.title}</span></a>
	{/if}
	<div class="what">
		<strong>{data.part}</strong>
		<span>{data.piece.title}{data.piece.composer ? ` · ${data.piece.composer}` : ''}</span>
	</div>
	{#if data.canReport}
		<button type="button" class="btn ghost small report" onclick={() => (reporting = true)} title={t.reports.report}><Icon name="flag" size={16} /><span class="word">{t.reports.report}</span></button>
	{/if}
	{#if data.counting}
		<p class="clock {status}" role="status">
			<Icon name="clock" size={16} />
			{#if status === 'counting'}
				<span><span class="word">{`${t.practice.viewer.counting} · `}</span>{t.practice.viewer.today(t.practice.duration(today))}</span>
			{:else if status === 'idle'}
				<button type="button" class="still" onclick={() => resume()}>{t.practice.viewer.idle}</button>
			{:else}
				<span>{t.practice.viewer[status]}</span>
			{/if}
		</p>
	{:else if data.own}
		<p class="clock off"><Icon name="clock" size={16} /><span>{t.practice.viewer.notCounting} <a href="/ueben/zeit">{t.practice.viewer.turnOn}</a></span></p>
	{/if}
</div>

{#if random}<RandomMode {random} />{/if}

{#snippet nextRandom()}
	<!-- In the toolbar, so it's there in full screen too. The viewer stays, and full screen with it. -->
	<a class="tool on" href={random?.next} data-sveltekit-reset="false">
		<Icon name="dice" size={16} /><span aria-hidden="true">{t.randomPiece.nextShort}</span><span class="sr-only">{t.randomPiece.next}</span>
	</a>
{/snippet}

{#snippet toolPanel(tool: string)}
	<!-- Another part has another recording; a running metronome carries on. -->
	{#key tool === 'tools' ? tool : data.file}
		{#if tool === 'takes'}
			{#if data.section}
				{@const { takes, canRecord } = data.section}
				<!-- Its player and recorder load only when opened. -->
				{#await import('#lib/components/SectionTakes.svelte') then { default: SectionTakes }}<SectionTakes file={data.file} {takes} {canRecord} />{/await}
			{/if}
		{:else}
			<PracticeTools tool={tool === 'recording' ? 'recording' : 'tools'} recording={data.recording} title={data.piece.title} {follower} />
		{/if}
	{/key}
{/snippet}

<!-- From piece to piece the page stays; the score starts anew for each part, but not in the random mode, where full screen carries on. -->
{#key random ? 'random' : data.file}
	<PracticeScore {follower} file={data.file} marks={data.marks} offers={data.offers} sharedAt={data.sharedAt} share={data.own} {tools} panel={toolPanel} popOut={canPopOut ? popOut : undefined} extra={random ? nextRandom : undefined} onpast={random ? pastRandom : undefined} bind:page />
{/key}

{#if random}
	<nav class="neighbours" aria-label={t.randomPiece.steps}>
		{#if random.previous}<a class="btn ghost previous" href={random.previous}><Icon name="back" size={16} />{t.randomPiece.previous}</a>{/if}
		<a class="btn next" href={random.next}><Icon name="dice" size={18} />{t.randomPiece.next}</a>
	</nav>
{:else if data.neighbours.previous || data.neighbours.next}
	<nav class="neighbours" aria-label={t.practice.viewer.neighbours}>
		{#each [{ part: data.neighbours.previous, side: 'previous' as const }, { part: data.neighbours.next, side: 'next' as const }] as { part, side } (side)}
			{#if part}
				<a class="btn ghost {side}" href="/ueben/{encodeURIComponent(part.id)}" onclick={() => (page = 1)}>
					{#if side === 'previous'}<Icon name="back" size={16} />{/if}
					<span class="to"><small>{t.practice.viewer[side]}</small><span>{part.piece}</span></span>
					{#if side === 'next'}<Icon name="chevron" size={16} />{/if}
				</a>
			{/if}
		{/each}
	</nav>
{/if}

{#if data.canReport}
	{#key data.file}
		<QuickReport pieceId={data.piece.id} fileId={data.file} part={data.part} {page} reports={data.reports} bind:open={reporting} />
	{/key}
{/if}

<p class="elsewhere"><a href={data.elsewhere} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />{t.practice.viewer.elsewhere}</a></p>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-3);
	}

	.back {
		margin: 0;
	}

	.what {
		display: grid;
		flex: 1;
		min-width: 0;
	}

	.what strong {
		font-size: var(--text-lg);
	}

	.what span {
		overflow: hidden;
		color: var(--text-muted);
		font-size: var(--text-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.clock {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* Paused, but a tap still counts the pause (#304): asked plainly, not greyed out. */
	.clock.idle {
		background: var(--accent-soft);
		color: var(--accent);
	}

	.still {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.clock.paused,
	.clock.full,
	.clock.stopped,
	.clock.off {
		background: color-mix(in oklab, var(--text-muted) 14%, transparent);
		color: var(--text-muted);
	}

	.clock.off {
		font-weight: 400;
	}

	.clock a {
		color: var(--accent);
		font-weight: 600;
	}

	/* Under the music, where it ends: on to the next piece. */
	.neighbours {
		display: flex;
		gap: var(--space-2);
		margin-top: var(--space-4);
	}

	.neighbours a {
		flex: 0 1 50%;
		min-width: 0;
		border-radius: var(--radius-l);
	}

	.neighbours .previous {
		justify-content: flex-start;
		text-align: left;
	}

	.neighbours .next {
		justify-content: flex-end;
		margin-left: auto;
		text-align: right;
	}

	.to {
		display: grid;
		min-width: 0;
	}

	.to small {
		color: var(--text-muted);
		font-weight: 400;
	}

	.to span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.elsewhere a {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.elsewhere {
		margin-top: var(--space-3);
	}

	/* A phone: one row, so the music starts high up; only a paused or stopped clock, which asks something, gets a row of its own. */
	@media (max-width: 560px) {
		.head {
			flex-wrap: nowrap;
			gap: var(--space-2);
			margin-bottom: var(--space-2);
		}

		/* Hidden from sight, not from screen readers: the icon buttons keep their names. */
		.word {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}

		.back,
		.report {
			flex: none;
			justify-content: center;
			min-width: 44px;
			min-height: 44px;
			padding: 0;
		}

		.what strong {
			overflow: hidden;
			font-size: var(--text-md);
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.clock {
			flex: none;
			padding: var(--space-1) var(--space-2);
			font-size: var(--text-xs);
		}

		.head:has(.clock:not(.counting)) {
			flex-wrap: wrap;
		}

		.clock:not(.counting) {
			order: 1;
			flex: 1 1 100%;
		}
	}
</style>
