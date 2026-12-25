import * as t from '#lib/i18n/texts.ts';
import { readState, recordIn, writeState } from '../app-state.ts';
import { maintainers } from '../maintainers.ts';
import { watchedPages } from '../website-texts.ts';
import { channels, channelsSetUp, deliver } from './deliver.ts';
import type { JobResult } from './index.ts';

/**
 * Opens the orchestra's website like a visitor, every ten minutes (#633): the start page, and the
 * concerts once everyone may see them. The website has no scheduled job of its own, and nobody
 * else would notice. The maintainers get one notice when it fails twice in a row, so a deploy
 * or a hiccup stays quiet, and one when it answers again. The app can't report its own outage:
 * that takes a service outside, see docs/wiki/Deploying.md.
 */

const STATE_KEY = 'website-watch';
const FAILURES_UNTIL_NOTICE = 2;
const TIMEOUT_MS = 10_000;

interface Watch {
	/** In a row, up to now. */
	failures: number;
	/** The maintainers know that it's down. */
	told: boolean;
	/** It answered at least once: an address that never worked is a matter of setup, not an outage. */
	seen: boolean;
}

const readWatch = () =>
	readState(STATE_KEY, (kept): Watch => {
		const { failures, told, seen } = recordIn<unknown>(kept);
		return { failures: typeof failures === 'number' ? failures : 0, told: told === true, seen: seen === true };
	});

/** Why a visitor doesn't get the page, or null when they do. */
async function problem(url: string): Promise<string | null> {
	try {
		const response = await fetch(url, { headers: { accept: 'text/html' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
		await response.body?.cancel();
		// 401 is the preview's password page: the website works, it just isn't open yet.
		return response.ok || response.status === 401 ? null : String(response.status);
	} catch (cause) {
		return cause instanceof Error && cause.name === 'TimeoutError' ? t.reminders.websiteTimeout : t.reminders.websiteNoAnswer;
	}
}

export async function watchWebsite(): Promise<JobResult> {
	const pages = await watchedPages();
	if (!pages.length) return { ok: true, summary: t.reminders.websiteNone };

	const found = await Promise.all(pages.map(async (url) => ({ url, why: await problem(url) })));
	const broken = found.filter((page) => page.why).map((page) => `${new URL(page.url).pathname} (${page.why})`);
	const before = await readWatch();
	const now: Watch = broken.length ? { ...before, failures: before.failures + 1 } : { failures: 0, told: false, seen: true };

	const isDown = now.failures >= FAILURES_UNTIL_NOTICE && before.seen && !before.told;
	const isBack = !broken.length && before.told;
	let told = '';
	if (isDown || isBack) {
		const ways = await channels();
		if (channelsSetUp(ways)) {
			const notice = {
				...(isDown
					? { title: t.reminders.websiteDownTitle, body: t.reminders.websiteDownBody(broken.join(', ')) }
					: { title: t.reminders.websiteBackTitle, body: t.reminders.websiteBackBody }),
				url: '/einstellungen/status',
				tag: 'website-watch'
			};
			const reached = (await Promise.all(maintainers().map((who) => deliver(who, notice, ways)))).filter(Boolean);
			told = ` ${t.reminders.maintainersTold(reached.length)}`;
		}
		now.told = isDown;
	}
	if (JSON.stringify(now) !== JSON.stringify(before)) await writeState(STATE_KEY, now);
	return { ok: !broken.length, summary: (broken.length ? t.reminders.websiteDown(broken.join(', ')) : t.reminders.websiteUp(pages.length)) + told };
}
