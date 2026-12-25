/** The store's types (#161); see index.ts. */

import type { ErrorGroup, ErrorReport } from '#lib/errors/errors.ts';
import type { Sample, VitalCount } from '#lib/vitals/vitals.ts';
import type { TabKey } from '#lib/repertoire/sheet.ts';
import type { PreparedImport } from './schema.ts';
import type { D1Statement } from './sql.ts';
import type { Stroke } from '#lib/practice/marks.ts';
import type { Planted } from '#lib/practice/forest.ts';
import type { PracticeDay } from '#lib/practice/practice.ts';
import type { Sharing, SummaryRow } from '#lib/practice/drills/sharing.ts';
import type { TourOutcome } from '#lib/tour/tour.ts';
import type { Ticket, TicketOrder, TicketSale } from '#lib/tickets/tickets.ts';
import type { PhotoConsent } from '#lib/parents/photos.ts';

/** Email and password sign-in: only the hash, and the stamp that changes with each new password. */
export interface Account {
	email: string;
	passwordHash: string;
	stamp: string;
}

export interface PushDevice {
	/** The push service's address for this device; also its id. */
	endpoint: string;
	email: string;
	/** The device's public key and secret for encrypting messages (base64url). */
	p256dh: string;
	auth: string;
	/** When the device was signed up, "2026-10-23 08:30:00" (UTC); for the member's data export. */
	createdAt?: string;
}

export interface SentReminder {
	kind: string;
	subject: string;
	/** "2026-10-23 08:30:00" (UTC). */
	sentAt: string;
}

export type { TourOutcome } from '#lib/tour/tour.ts';
export type { PracticeDay } from '#lib/practice/practice.ts';
export type { Stroke } from '#lib/practice/marks.ts';
export type { ErrorGroup, ErrorReport } from '#lib/errors/errors.ts';

/** One page's marks in a part. */
export interface PageMarks {
	file: string;
	page: number;
	strokes: Stroke[];
}

/** A member's marks in a part, offered to the others who play it: a copy of their pages then. */
export interface MarkShare {
	id: string;
	sender: string;
	file: string;
	/** By page. */
	pages: Record<number, Stroke[]>;
	/** When it was offered, like SQLite's datetime('now'). */
	at: string;
}

/** How a member answered an offer: took all of it, some marks by hand, or none. */
export type ShareAnswer = 'all' | 'some' | 'declined';

/** What the completeness check found for one file in the archive (#93). */
export interface PartCheck {
	fileId: string;
	/** Drive's modifiedTime when it was checked; a newer one is checked again. */
	modified: string;
	/** Its pages; null when it isn't a readable PDF. */
	pages: number | null;
	/** Too big to check within the CPU limit. */
	skipped: boolean;
	/** An organiser said the hint is wrong. */
	dismissed: boolean;
}

/**
 * One row of a tab of the orchestra's data (#186): its cells by column key, empty ones left
 * out, a link as the text it points to (see schema.ts).
 */
export interface DataRow {
	id: number;
	/** Counts the row's changes: a save names the one it read and fails if the row changed since. */
	rev: number;
	cells: Record<string, string>;
}

/** A number that changes with every change to the data people maintain. */
export interface DataState {
	version: number;
}

/** What a save answered: the HTTP status and the action result as sent. */
export interface StoredResult {
	status: number;
	body: string;
}

/** Taken: run the save. Running: another request with this id is saving now. Otherwise its answer. */
export type RequestClaim = 'claimed' | 'running' | StoredResult;

export interface Store {
	kind: 'd1' | 'memory';
	/** The newest migration applied, e.g. "0001_reminders.sql"; null before the first. */
	schemaVersion(): Promise<string | null>;
	/** Applies the migrations not applied yet; returns their names. */
	migrate(): Promise<string[]>;

	savePush(device: PushDevice): Promise<void>;
	deletePush(endpoint: string): Promise<void>;
	/** A member's devices. */
	pushOf(email: string): Promise<PushDevice[]>;
	allPush(): Promise<PushDevice[]>;

	/** Which of these reminders already went out, as `${subject}\n${recipient}`. */
	sentReminders(kind: string, subjects: string[]): Promise<Set<string>>;
	logReminder(kind: string, subject: string, recipient: string): Promise<void>;
	/** The reminders one person got, oldest first; for their data export (#158). */
	remindersOf(recipient: string): Promise<SentReminder[]>;
	/** Forgets the reminders one person got; for "Mitglied löschen" (#158). */
	deleteRemindersOf(recipient: string): Promise<void>;
	/** Forgets reminders older than this many days. */
	pruneReminders(days: number): Promise<void>;

	/** Members who turned email reminders off (#123). */
	mailOptOuts(): Promise<Set<string>>;
	setMailOptOut(email: string, off: boolean): Promise<void>;

	/** The password account for an email, if one was made. */
	accountOf(email: string): Promise<Account | null>;
	/** Sets an account's password, making the account if needed. */
	saveAccount(account: Account): Promise<void>;
	/** Forgets an account; for "Mitglied löschen". */
	deleteAccount(email: string): Promise<void>;

	/** Sessions of this address from before this moment (seconds since the epoch) have ended; null: none were. */
	sessionsEndedAt(email: string): Promise<number | null>;
	/** Ends the sessions of these addresses that began before `at`. */
	endSessions(emails: string[], at: number): Promise<void>;
	/** Forgets it again; for "Mitglied löschen". */
	forgetSessionEnds(emails: string[]): Promise<void>;

	/** Counts one opening of a page (#185): its route pattern, on a day, by role. Nothing about who. */
	countPage(day: string, route: string, role: PageRole): Promise<void>;
	/** The openings since a day ("2026-10-09"), summed per route and role, most opened first. */
	pageCounts(since: string): Promise<PageCount[]>;
	/** Forgets the counts from before a day. */
	prunePageCounts(before: string): Promise<void>;
	/** Counts what browsers measured on a day (#187), one more per sample's bucket. */
	countVitals(day: string, samples: Sample[]): Promise<void>;
	/** The counts since a day, summed over the days. */
	vitals(since: string): Promise<VitalCount[]>;
	/** Forgets the days before this one. */
	pruneVitals(before: string): Promise<void>;

	/** Whether a member finished or skipped the tour; null while they haven't seen it. */
	tourOf(email: string): Promise<TourOutcome | null>;
	/** Remembers how the tour ended; null forgets it, so it's offered again. */
	setTour(email: string, outcome: TourOutcome | null): Promise<void>;

	/** Whether a member turned practice time on; off for everyone else. Only for the member themself. */
	practiceOn(email: string): Promise<boolean>;
	setPracticeOn(email: string, on: boolean): Promise<void>;
	/** Adds seconds to a member's day, up to `cap` for that day. */
	addPractice(email: string, day: string, seconds: number, cap: number): Promise<void>;
	/** A member's own days, oldest first. Never all members': only the forest below reads more than one. */
	practiceOf(email: string): Promise<PracticeDay[]>;
	/** Forgets all of a member's practice time. */
	deletePractice(email: string): Promise<void>;

	/** Whether a member planted their practice tree in the orchestra's forest (#665). */
	inForest(email: string): Promise<boolean>;
	setInForest(email: string, on: boolean): Promise<void>;
	/**
	 * Every planted tree whose member has practice time on: all their seconds, and those since a
	 * day. The one place that reads several members' time, and only of those who chose this.
	 */
	forest(since: string): Promise<Planted[]>;

	/** What a member shares from the Übebereich (#300); null while they share nothing. */
	drillSharing(email: string): Promise<Sharing | null>;
	/** Everyone who shares anything, with what. For the board and the leaders' view. */
	drillSharingAll(): Promise<Map<string, Sharing>>;
	/** Sets what a member shares; sharing nothing deletes the choice and every summary sent. */
	setDrillSharing(email: string, sharing: Sharing): Promise<void>;
	/** Replaces a member's summaries of these days and skills with what the device sent. */
	saveDrillDays(email: string, rows: SummaryRow[]): Promise<void>;
	/** The summaries of some members since a day, oldest first. */
	drillDaysOf(emails: string[], since: string): Promise<(SummaryRow & { email: string })[]>;
	/** The parent who allowed a young player on the board and to the leaders; null if none did. */
	drillConsentOf(child: string): Promise<string | null>;
	/** A parent allows (or, with false, takes back) their child's sharing beyond the family. */
	setDrillConsent(child: string, parent: string, allowed: boolean): Promise<void>;
	/** Who may appear in the orchestra's photos and videos (#299), by email; no entry: not answered. */
	photoConsentAll(): Promise<Map<string, PhotoConsent>>;
	/** Records the answer for a member, given by them or a parent; null forgets it. */
	setPhotoConsent(email: string, allowed: boolean | null, by: string): Promise<void>;
	/** The drills an administrator opened for a member (#327). */
	drillUnlocksOf(email: string): Promise<string[]>;
	/** Every member with drills opened by an administrator, for the admin page. */
	drillUnlocksAll(): Promise<Map<string, string[]>>;
	/** Replaces the drills opened for a member; none forgets them. */
	setDrillUnlocks(email: string, cards: string[], by: string): Promise<void>;
	/**
	 * Puts `stand` where `email` gave something to someone else: drills they opened, photo
	 * answers they gave for a child. For "Mitglied löschen" (#465); what was given stays.
	 */
	replaceGrantor(email: string, stand: string): Promise<void>;
	/** A member's Übebereich progress as last saved from a device, as JSON (#300); null if none. */
	drillProgressOf(email: string): Promise<string | null>;
	/** Replaces a member's progress; null forgets it. */
	setDrillProgress(email: string, json: string | null): Promise<void>;

	/** A member's own marks in one part, or in all parts without `file`; by page. */
	marksOf(email: string, file?: string): Promise<PageMarks[]>;
	/** Replaces one page's marks; no strokes forget the page. */
	saveMarks(email: string, file: string, page: number, strokes: Stroke[]): Promise<void>;
	/** Forgets all of a member's marks, with their offers and their answers to others' offers. */
	deleteMarks(email: string): Promise<void>;

	/** Offers the member's marks in a part to their section; replaces an earlier offer of that part. */
	shareMarks(sender: string, file: string, pages: Record<number, Stroke[]>): Promise<MarkShare>;
	/** Takes the member's offer in a part back. */
	unshareMarks(sender: string, file: string): Promise<void>;
	/** One offer, answered or not. */
	shareById(id: string): Promise<MarkShare | null>;
	/** The member's own offer in a part, if they made one. */
	shareOf(sender: string, file: string): Promise<MarkShare | null>;
	/** Others' offers in a part that the member hasn't answered yet, newest first. */
	sharesFor(email: string, file: string): Promise<MarkShare[]>;
	answerShare(id: string, email: string, answer: ShareAnswer): Promise<void>;

	/** Everything the completeness check found (#93). */
	partChecks(): Promise<PartCheck[]>;
	/** Saves a check; a dismissed hint stays dismissed while the file is the same version. */
	savePartCheck(check: Omit<PartCheck, 'dismissed'>): Promise<void>;
	dismissPartCheck(fileId: string): Promise<void>;
	/** Forgets every check, so the archive is read again from the start; for the demo's reset. */
	clearPartChecks(): Promise<void>;

	/** Counts one more error of its kind (#191); a new kind starts unnotified. */
	logError(report: ErrorReport): Promise<void>;
	/** The kinds of errors seen within this many days, the latest first. */
	errorLog(days: number): Promise<ErrorGroup[]>;
	/** Remembers that the admins were told about these kinds. */
	markErrorsNotified(fingerprints: string[]): Promise<void>;
	/** Forgets kinds not seen for this many days; 0 forgets all ("erledigt" on /status). */
	pruneErrors(days: number): Promise<void>;

	/**
	 * Saves that happen once (#191): takes the request for this save, or says it already ran
	 * (with its answer) or is still running elsewhere. A request left running for over a minute
	 * (its instance gone) is taken again.
	 */
	claimRequest(key: string): Promise<RequestClaim>;
	/** The save's answer, to give again to a repeat; null forgets the request, so a retry runs it again. */
	finishRequest(key: string, result: StoredResult | null): Promise<void>;
	/** Forgets requests older than this many hours. */
	pruneRequests(hours: number): Promise<void>;

	/** The version of the orchestra's data (#186), for the caches. */
	dataState(): Promise<DataState>;
	/** Everything readData gives, with the version it is of: one read, so a new instance needs one round trip. */
	readAllData(): Promise<DataState & { data: Partial<Record<TabKey, DataRow[]>> }>;
	/** The tabs that exist with their rows in order; only `tabs` if given. */
	readData(tabs?: TabKey[]): Promise<Partial<Record<TabKey, DataRow[]>>>;
	/** Adds an empty tab; nothing if it exists. */
	addDataTab(tab: TabKey): Promise<void>;
	/** Adds rows; DataCheckError when one breaks a link or check (schema.ts), and then none is added. */
	appendData(tab: TabKey, rows: Record<string, string>[]): Promise<void>;
	/** Replaces the cells of these rows; DataConflictError, and nothing saved, if one changed since its `rev`. */
	updateData(tab: TabKey, rows: DataRow[]): Promise<void>;
	/** Deletes rows as read; DataConflictError if one changed since, DataCheckError if something still links to one. */
	deleteData(tab: TabKey, rows: Pick<DataRow, 'id' | 'rev'>[]): Promise<void>;
	/** Replaces all rows of a tab, e.g. a generated one. */
	replaceData(tab: TabKey, rows: Record<string, string>[]): Promise<void>;
	/** Replaces all tabs and rows at once, and runs `also` with them; for the restore from a backup. */
	importData(prepared: PreparedImport, tabs: TabKey[], also?: D1Statement[]): Promise<void>;

	/** The ticket sale of a concert (docs/tickets-plan.md); null if it never had one. */
	ticketSale(concertId: string): Promise<TicketSale | null>;
	/** Every concert's sale, open or not. */
	ticketSales(): Promise<TicketSale[]>;
	saveTicketSale(sale: TicketSale): Promise<void>;
	/**
	 * Places an order with its tickets, only if they still fit under `capacity` together with
	 * every ticket of the concert's orders that aren't cancelled; false, and nothing kept, if not.
	 * Two orders at once can't both take the last seats. Freikarten (channel 'free') don't count,
	 * and a null capacity places the order without a check.
	 */
	placeTicketOrder(order: TicketOrder, tickets: Ticket[], capacity: number | null): Promise<boolean>;
	/** One order with its tickets. */
	ticketOrder(id: string): Promise<{ order: TicketOrder; tickets: Ticket[] } | null>;
	/** Every order of a concert, cancelled ones too, oldest first, with all their tickets. */
	ticketOrders(concertId: string): Promise<{ orders: TicketOrder[]; tickets: Ticket[] }>;
	setTicketOrderStatus(id: string, status: TicketOrder['status']): Promise<void>;
	/** Check-ins from the door; a ticket keeps the first one, so a second phone can't overwrite it. */
	checkInTickets(concertId: string, entries: { code: string; at: string; by: string }[]): Promise<void>;
	/** Forgets a concert's orders, tickets and check-ins, and its sale; some weeks after the concert. */
	deleteTicketsOf(concertId: string): Promise<void>;

	/**
	 * Counts one more use of `key` in a window of this many minutes and returns the count so
	 * far, this one included; a window older than that starts again at 1. For rate limits.
	 */
	hit(key: string, windowMinutes: number): Promise<number>;
	/** Forgets rate-limit windows that started this many hours ago or earlier; from the daily retention job. */
	pruneHits(hours: number): Promise<void>;

	/** The apps a member connected over OAuth (docs/wiki/MCP.md), most recently used first. */
	grantsOf(email: string): Promise<OAuthGrant[]>;
	grantById(id: string): Promise<OAuthGrant | null>;
	/** Remembers a member's consent for an app, with the hash of its first refresh token. */
	saveGrant(grant: Omit<OAuthGrant, 'createdAt' | 'usedAt'>): Promise<void>;
	/**
	 * Replaces the refresh token's hash, only if it still is `from`, and notes the use. False
	 * when it isn't: the token was used already, by a retry or by someone who copied it.
	 */
	rotateGrant(id: string, from: string, to: string): Promise<boolean>;
	/** Ends one connection; only the member's own, so an id alone can't end another's. */
	deleteGrant(id: string, email: string): Promise<void>;
	/** Ends every connection of a member; for "Mitglied löschen". */
	deleteGrantsOf(email: string): Promise<void>;
	/** Forgets connections unused for this many days; from the daily retention job. */
	pruneGrants(days: number): Promise<void>;

	getState(key: string): Promise<string | null>;
	setState(key: string, value: string): Promise<void>;
}

/**
 * An app a member connected over OAuth (docs/wiki/MCP.md), e.g. Claude, for the MCP server:
 * one per consent, until it is revoked on /profil or goes unused for GRANT_IDLE_DAYS.
 */
export interface OAuthGrant {
	id: string;
	email: string;
	/** The name the app registered with, as it said it; shown with `redirectHost`. */
	client: string;
	/** Where the consent sent the member back to: the app's real address, which a name can't fake. */
	redirectHost: string;
	/** "read", or "read write". */
	scope: string;
	/** SHA-256 of the refresh token valid now (base64url); each use replaces it. */
	refreshHash: string;
	/** "2026-12-14 08:30:00" (UTC). */
	createdAt: string;
	usedAt: string;
}

export const reminderKey = (subject: string, recipient: string) => `${subject}\n${recipient}`;

/** Who opened a page, as a role only: members, organisers, or visitors while sign-in is off. */
export type PageRole = 'mitglied' | 'verwaltung' | 'gast';

export interface PageCount {
	route: string;
	role: PageRole;
	views: number;
}
