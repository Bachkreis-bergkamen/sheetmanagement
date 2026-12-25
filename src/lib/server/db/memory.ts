import { fingerprint, type ErrorGroup } from '#lib/errors/errors.ts';
import { reminderKey, type Account, type MarkShare, type OAuthGrant, type PageCount, type PageMarks, type PageRole, type PartCheck, type PushDevice, type Store, type StoredResult, type TourOutcome } from './types.ts';
import { memoryData } from './data-memory.ts';
import { memoryTickets } from './tickets-memory.ts';
import { MIGRATIONS } from './sql.ts';
import type { Sharing, SummaryRow } from '#lib/practice/drills/sharing.ts';
import type { Device, Metric, VitalCount } from '#lib/vitals/vitals.ts';
import type { PhotoConsent } from '#lib/parents/photos.ts';

/** Like SQLite's datetime('now'). */
const sqlTime = (at: number) => new Date(at).toISOString().slice(0, 19).replace('T', ' ');

/** A save still "running" after this long lost its instance; a retry takes it over. */
const STALE_REQUEST_MS = 60_000;

/** The store without D1: demo, tests, dev without Wrangler. Gone on restart, like the demo's sheet. */
export function memoryStore(now = () => Date.now()): Store {
	const push = new Map<string, PushDevice>();
	const sent = new Map<string, number>();
	const state = new Map<string, string>();
	const optOut = new Set<string>();
	const accounts = new Map<string, Account>();
	const sessionEnds = new Map<string, number>();
	const tours = new Map<string, TourOutcome>();
	/** Page openings by day, route and role, as a JSON key. */
	const pageViews = new Map<string, number>();
	const practiceOptIn = new Set<string>();
	const forest = new Set<string>();
	/** Seconds by member, then by day. */
	const practice = new Map<string, Map<string, number>>();
	const drillSharing = new Map<string, Sharing>();
	/** Summaries by member, then by `${day} ${skill}`. */
	const drillDays = new Map<string, Map<string, SummaryRow>>();
	/** Parent consent by child. */
	const drillConsent = new Map<string, string>();
	/** Photo consent by member (#299). */
	const photoConsent = new Map<string, PhotoConsent>();
	/** Drills opened by an administrator, by member. */
	const drillUnlocks = new Map<string, string[]>();
	const drillProgress = new Map<string, string>();
	/** Marks by member, then by `${page} ${file}`. */
	const marks = new Map<string, Map<string, PageMarks>>();
	/** Offers by id; answers as `${id} ${email}`. */
	const shares = new Map<string, MarkShare>();
	const answers = new Set<string>();
	const hits = new Map<string, { count: number; since: number }>();
	const partChecks = new Map<string, PartCheck>();
	const errors = new Map<string, ErrorGroup>();
	const requests = new Map<string, { startedAt: number; result?: StoredResult }>();
	const vitalCounts = new Map<string, number>();
	const grants = new Map<string, OAuthGrant>();
	const daysAgo = (days: number) => sqlTime(now() - days * 86_400_000);
	const latest = MIGRATIONS.at(-1)?.[0] ?? null;

	return {
		kind: 'memory',
		schemaVersion: async () => latest,
		migrate: async () => [],

		async savePush(device) {
			push.set(device.endpoint, { ...device, createdAt: push.get(device.endpoint)?.createdAt ?? sqlTime(now()) });
		},
		async deletePush(endpoint) {
			push.delete(endpoint);
		},
		pushOf: async (email) => [...push.values()].filter((device) => device.email === email),
		allPush: async () => [...push.values()],

		async sentReminders(kind, subjects) {
			const wanted = new Set(subjects);
			return new Set(
				[...sent.keys()].filter((key) => key.startsWith(`${kind}\n`) && wanted.has(key.split('\n')[1])).map((key) => key.slice(kind.length + 1))
			);
		},
		async logReminder(kind, subject, recipient) {
			const key = `${kind}\n${reminderKey(subject, recipient)}`;
			if (!sent.has(key)) sent.set(key, now());
		},
		async remindersOf(recipient) {
			return [...sent]
				.map(([key, at]) => ({ parts: key.split('\n'), at }))
				.filter(({ parts }) => parts[2] === recipient)
				.map(({ parts, at }) => ({ kind: parts[0], subject: parts[1], sentAt: sqlTime(at) }));
		},
		async deleteRemindersOf(recipient) {
			for (const key of sent.keys()) if (key.split('\n')[2] === recipient) sent.delete(key);
		},
		async pruneReminders(days) {
			for (const [key, at] of sent) if (at < now() - days * 86_400_000) sent.delete(key);
		},

		mailOptOuts: async () => new Set(optOut),
		async setMailOptOut(email, off) {
			if (off) optOut.add(email);
			else optOut.delete(email);
		},

		accountOf: async (email) => {
			const account = accounts.get(email);
			return account ? { ...account } : null;
		},
		async saveAccount(account) {
			accounts.set(account.email, { ...account });
		},
		async deleteAccount(email) {
			accounts.delete(email);
		},

		sessionsEndedAt: async (email) => sessionEnds.get(email) ?? null,
		async endSessions(emails, at) {
			for (const email of emails) sessionEnds.set(email, at);
		},
		async forgetSessionEnds(emails) {
			for (const email of emails) sessionEnds.delete(email);
		},

		async countPage(day, route, role) {
			const key = JSON.stringify([day, route, role]);
			pageViews.set(key, (pageViews.get(key) ?? 0) + 1);
		},
		async pageCounts(since) {
			const sums = new Map<string, PageCount>();
			for (const [key, views] of pageViews) {
				const [day, route, role] = JSON.parse(key) as [string, string, PageRole];
				if (day < since) continue;
				const sum = sums.get(route + ' ' + role) ?? { route, role, views: 0 };
				sum.views += views;
				sums.set(route + ' ' + role, sum);
			}
			return [...sums.values()].sort((a, b) => b.views - a.views || a.route.localeCompare(b.route) || a.role.localeCompare(b.role));
		},
		async prunePageCounts(before) {
			for (const key of pageViews.keys()) if ((JSON.parse(key) as string[])[0] < before) pageViews.delete(key);
		},

		async countVitals(day, samples) {
			for (const { route, device, metric, bucket } of samples) {
				const key = JSON.stringify([day, route, device, metric, bucket]);
				vitalCounts.set(key, (vitalCounts.get(key) ?? 0) + 1);
			}
		},
		async vitals(since) {
			const sums = new Map<string, VitalCount>();
			for (const [key, count] of vitalCounts) {
				const [day, route, device, metric, bucket] = JSON.parse(key) as [string, string, Device, Metric, number];
				if (day < since) continue;
				const id = JSON.stringify([route, device, metric, bucket]);
				const sum = sums.get(id) ?? { route, device, metric, bucket, count: 0 };
				sum.count += count;
				sums.set(id, sum);
			}
			return [...sums.values()];
		},
		async pruneVitals(before) {
			for (const key of vitalCounts.keys()) if ((JSON.parse(key) as string[])[0] < before) vitalCounts.delete(key);
		},

		tourOf: async (email) => tours.get(email) ?? null,
		async setTour(email, outcome) {
			if (outcome) tours.set(email, outcome);
			else tours.delete(email);
		},

		practiceOn: async (email) => practiceOptIn.has(email),
		async setPracticeOn(email, on) {
			if (on) practiceOptIn.add(email);
			else practiceOptIn.delete(email);
		},
		async addPractice(email, day, seconds, cap) {
			const days = practice.get(email) ?? new Map<string, number>();
			days.set(day, Math.min(cap, (days.get(day) ?? 0) + seconds));
			practice.set(email, days);
		},
		practiceOf: async (email) =>
			[...(practice.get(email) ?? [])].map(([day, seconds]) => ({ day, seconds })).sort((a, b) => a.day.localeCompare(b.day)),
		async deletePractice(email) {
			practice.delete(email);
		},

		inForest: async (email) => forest.has(email),
		async setInForest(email, on) {
			if (on) forest.add(email);
			else forest.delete(email);
		},
		forest: async (since) =>
			[...forest]
				.filter((email) => practiceOptIn.has(email))
				.map((email) => {
					const days = [...(practice.get(email) ?? [])];
					const sum = (of: typeof days) => of.reduce((all, [, seconds]) => all + seconds, 0);
					return { email, total: sum(days), since: sum(days.filter(([day]) => day >= since)) };
				}),

		drillSharing: async (email) => (drillSharing.has(email) ? { ...drillSharing.get(email)! } : null),
		drillSharingAll: async () => new Map([...drillSharing].map(([email, sharing]) => [email, { ...sharing }])),
		async setDrillSharing(email, sharing) {
			if (sharing.board || sharing.leaders || sharing.parents) drillSharing.set(email, { ...sharing });
			else {
				drillSharing.delete(email);
				drillDays.delete(email);
			}
		},
		async saveDrillDays(email, rows) {
			const days = drillDays.get(email) ?? new Map<string, SummaryRow>();
			for (const row of rows) days.set(`${row.day} ${row.skill}`, { ...row });
			drillDays.set(email, days);
		},
		drillDaysOf: async (emails, since) =>
			emails
				.flatMap((email) => [...(drillDays.get(email)?.values() ?? [])].filter((row) => row.day >= since).map((row) => ({ email, ...row })))
				.sort((a, b) => a.day.localeCompare(b.day) || a.email.localeCompare(b.email) || a.skill.localeCompare(b.skill)),
		drillConsentOf: async (child) => drillConsent.get(child) ?? null,
		async setDrillConsent(child, parent, allowed) {
			if (allowed) drillConsent.set(child, parent);
			else drillConsent.delete(child);
		},
		photoConsentAll: async () => new Map([...photoConsent].map(([email, consent]) => [email, { ...consent }])),
		async setPhotoConsent(email, allowed, by) {
			if (allowed === null) photoConsent.delete(email);
			else photoConsent.set(email, { allowed, by, at: sqlTime(now()) });
		},
		async replaceGrantor(email, stand) {
			// Drills opened aren't kept with who opened them here; photo answers are.
			for (const [child, consent] of photoConsent) if (consent.by === email) photoConsent.set(child, { ...consent, by: stand });
		},
		drillUnlocksOf: async (email) => [...(drillUnlocks.get(email) ?? [])],
		drillUnlocksAll: async () => new Map([...drillUnlocks].map(([email, cards]) => [email, [...cards]])),
		async setDrillUnlocks(email, cards) {
			if (cards.length) drillUnlocks.set(email, [...new Set(cards)].sort());
			else drillUnlocks.delete(email);
		},
		drillProgressOf: async (email) => drillProgress.get(email) ?? null,
		async setDrillProgress(email, json) {
			if (json === null) drillProgress.delete(email);
			else drillProgress.set(email, json);
		},
		marksOf: async (email, file) =>
			[...(marks.get(email)?.values() ?? [])]
				.filter((page) => file === undefined || page.file === file)
				.sort((a, b) => a.file.localeCompare(b.file) || a.page - b.page),
		async saveMarks(email, file, page, strokes) {
			const pages = marks.get(email) ?? new Map<string, PageMarks>();
			if (strokes.length) pages.set(`${page} ${file}`, { file, page, strokes });
			else pages.delete(`${page} ${file}`);
			marks.set(email, pages);
		},
		async deleteMarks(email) {
			marks.delete(email);
			for (const share of [...shares.values()]) if (share.sender === email) await this.unshareMarks(email, share.file);
			for (const answer of [...answers]) if (answer.endsWith(` ${email}`)) answers.delete(answer);
		},

		async shareMarks(sender, file, pages) {
			await this.unshareMarks(sender, file);
			const share: MarkShare = { id: crypto.randomUUID(), sender, file, pages: structuredClone(pages), at: sqlTime(now()) };
			shares.set(share.id, share);
			return structuredClone(share);
		},
		async unshareMarks(sender, file) {
			for (const [id, share] of shares) {
				if (share.sender !== sender || share.file !== file) continue;
				shares.delete(id);
				for (const answer of [...answers]) if (answer.startsWith(`${id} `)) answers.delete(answer);
			}
		},
		shareById: async (id) => structuredClone(shares.get(id) ?? null),
		shareOf: async (sender, file) => structuredClone([...shares.values()].find((share) => share.sender === sender && share.file === file) ?? null),
		sharesFor: async (email, file) =>
			structuredClone(
				[...shares.values()]
					.filter((share) => share.file === file && share.sender !== email && !answers.has(`${share.id} ${email}`))
					.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
			),
		async answerShare(id, email) {
			answers.add(`${id} ${email}`);
		},

		partChecks: async () => [...partChecks.values()],
		async savePartCheck(check) {
			const old = partChecks.get(check.fileId);
			partChecks.set(check.fileId, { ...check, dismissed: !!old?.dismissed && old.modified === check.modified });
		},
		async dismissPartCheck(fileId) {
			const old = partChecks.get(fileId);
			if (old) partChecks.set(fileId, { ...old, dismissed: true });
		},
		async clearPartChecks() {
			partChecks.clear();
		},

		async logError(report) {
			const key = fingerprint(report);
			const old = errors.get(key);
			const at = sqlTime(now());
			errors.set(key, old ? { ...old, count: old.count + 1, lastAt: at, status: report.status } : { ...report, fingerprint: key, count: 1, firstAt: at, lastAt: at, notified: false });
		},
		errorLog: async (days) =>
			[...errors.values()]
				.filter((group) => group.lastAt >= daysAgo(days))
				.sort((a, b) => b.lastAt.localeCompare(a.lastAt))
				.slice(0, 200),
		async markErrorsNotified(fingerprints) {
			for (const key of fingerprints) {
				const group = errors.get(key);
				if (group) errors.set(key, { ...group, notified: true });
			}
		},
		async pruneErrors(days) {
			for (const [key, group] of errors) if (days <= 0 || group.lastAt < daysAgo(days)) errors.delete(key);
		},

		async claimRequest(key) {
			const old = requests.get(key);
			if (old?.result) return old.result;
			if (old && now() - old.startedAt < STALE_REQUEST_MS) return 'running';
			requests.set(key, { startedAt: now() });
			return 'claimed';
		},
		async finishRequest(key, result) {
			const old = requests.get(key);
			if (!result) requests.delete(key);
			else requests.set(key, { startedAt: old?.startedAt ?? now(), result });
		},
		async pruneRequests(hours) {
			for (const [key, request] of requests) if (now() - request.startedAt >= hours * 3_600_000) requests.delete(key);
		},

		// The orchestra's data (#186).
		...memoryData(),
		...memoryTickets(),

		async hit(key, windowMinutes) {
			const last = hits.get(key);
			const next = last && last.since >= now() - windowMinutes * 60_000 ? { ...last, count: last.count + 1 } : { count: 1, since: now() };
			hits.set(key, next);
			return next.count;
		},
		async pruneHits(hours) {
			for (const [key, hit] of hits) if (now() - hit.since >= hours * 3_600_000) hits.delete(key);
		},

		grantsOf: async (email) =>
			[...grants.values()]
				.filter((grant) => grant.email === email)
				.sort((a, b) => b.usedAt.localeCompare(a.usedAt))
				.map((grant) => ({ ...grant })),
		grantById: async (id) => (grants.has(id) ? { ...grants.get(id)! } : null),
		async saveGrant(grant) {
			const at = sqlTime(now());
			grants.set(grant.id, { ...grant, createdAt: at, usedAt: at });
		},
		async rotateGrant(id, from, to) {
			const grant = grants.get(id);
			if (!grant || grant.refreshHash !== from) return false;
			grants.set(id, { ...grant, refreshHash: to, usedAt: sqlTime(now()) });
			return true;
		},
		async deleteGrant(id, email) {
			if (grants.get(id)?.email === email) grants.delete(id);
		},
		async deleteGrantsOf(email) {
			for (const [id, grant] of grants) if (grant.email === email) grants.delete(id);
		},
		async pruneGrants(days) {
			const cutoff = daysAgo(days);
			for (const [id, grant] of grants) if (grant.usedAt <= cutoff) grants.delete(id);
		},

		getState: async (key) => state.get(key) ?? null,
		async setState(key, value) {
			state.set(key, value);
		}
	};
}
