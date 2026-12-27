import { error } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { beatSeconds, MAX_BEAT_SECONDS, MAX_QUEUED_SECONDS } from '#lib/practice/practice.ts';
import { getCatalog } from '#lib/server/catalog.ts';
import { getStore } from '#lib/server/db/index.ts';
import { ownPart, recordPractice } from '#lib/server/practice.ts';
import { getMusicConfig, readAccessList } from '#lib/server/repertoire.ts';
import type { RequestHandler } from './$types';

/**
 * At most this many reports per member and minute; the viewer sends one every 30 seconds, plus
 * one when the page is hidden and time kept on the device while offline.
 */
const PER_MINUTE = 6;

/** The id a report kept on the device is sent with (practice-queue.ts), and how long it's known. */
const REPORT_ID = /^[\w-]{1,64}$/;
const REPORT_MINUTES = 24 * 60;

/**
 * Practice time from the practice viewer (/ueben/<file>): `{ file, seconds }` every 30 seconds
 * while the part is open, visible and in use. Counted only for the signed-in member, only
 * when they turned it on, and only for a part of their own instrument.
 */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = locals.access.user;
	if (locals.auth !== 'on' || !user || !locals.access.member) error(403, t.messages.signInFirst);
	const body = (await request.json().catch(() => null)) as { file?: unknown; seconds?: unknown; queued?: unknown; report?: unknown } | null;
	// Time kept on the device while offline comes in one report per part (#304).
	const seconds = beatSeconds(body?.seconds, body?.queued === true ? MAX_QUEUED_SECONDS : MAX_BEAT_SECONDS);
	if (typeof body?.file !== 'string' || !seconds) return new Response(null, { status: 204 });

	const email = normalizeEmail(user.email);
	const [catalog, access, music] = await Promise.all([getCatalog(), readAccessList(), getMusicConfig()]);
	// A failed read is not "not your part": 503, so the viewer keeps the time and keeps counting (#304).
	if (!catalog.ok || access.failed) error(503, t.messages.archiveUnavailable);
	const member = access.list?.membersByEmail.get(email);
	if (!member || !ownPart(catalog.catalog, member.instrument ?? '', music, body.file, member.orchestras)) error(404, t.messages.noFile);
	if ((await getStore().hit(`practice:${email}`, 1)) > PER_MINUTE) error(429);
	// A report from the device sent again because its answer got lost (#303): counted once. Marked
	// before counting, so a second copy arriving while the first is still being counted is skipped
	// too. Remembered as long as rate-limit windows (a day), which covers the next tries.
	const report = typeof body.report === 'string' && REPORT_ID.test(body.report) ? body.report : null;
	if (report && (await getStore().hit(`practice-report:${email}:${report}`, REPORT_MINUTES)) > 1) return new Response(null, { status: 204 });
	const counted = await recordPractice(email, seconds);
	return new Response(null, { status: counted ? 204 : 409 });
};
