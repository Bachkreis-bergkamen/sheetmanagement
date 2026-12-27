import { config } from '#lib/config/index.ts';
import { isUnplannedWish, reportSubject } from '#lib/feedback/feedback.ts';
import { formatDay } from '#lib/events/format.ts';
import * as t from '#lib/i18n/texts.ts';
import { urgentDuties } from '#lib/duties/duties.ts';
import { instrumentName, loansToLookAt } from '#lib/lending/lending.ts';
import { urgentLoans } from '#lib/loans/loans.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import { mayFor, normalizeEmail } from '#lib/access/access.ts';
import { getLibrary, orchestraOf } from './library.ts';
import { getAccessList, getAttendance, getFeedback, getLoans, getScanTasks } from './repertoire.ts';
import { features } from './env.ts';
import { DUTY_RIGHT, dutyStore } from './duties.ts';
import { LENDING_RIGHT, lendingStore } from './lending.ts';
import { ALBUM_RIGHT, albumStore } from './album.ts';
import { unansweredPolls } from './polls.ts';
import { waitingGreetings } from './favourites.ts';
import { waitingOffers } from './offers.ts';
import { waitingNewcomers } from './newcomers.ts';
import { unreadKummer } from './kummer.ts';
import { getSchedule } from './schedule.ts';
import { waitingStories } from './stories.ts';
import { websiteGaps } from './website-gaps.ts';

/** Rehearsals this many days back still ask for their attendance to be taken. */
const ATTENDANCE_DAYS = 14;

export interface OpenWork {
	reports: number;
	/** Ideas for the app. Piece wishes ask nothing of anyone until a programme is planned, so they're there instead (openWishes). */
	wishes: number;
	requests: number;
	/** Requests to play along from the website nobody answered yet (#621). */
	newcomers: number;
	/** Rented music due within two weeks or overdue (#119). */
	loans: number;
	/** The orchestra's instruments due back within two weeks, overdue, or with a wish to keep it longer (#296, #549). */
	instruments: number;
	/** Dates within two weeks with duties nobody took yet (#298). */
	duties: number;
	/** Concerts within six weeks the website still lacks something about (#640). */
	website: number;
	/** Photos members uploaded that wait for approval (#66), and memories from the website. */
	photos: number;
	/** Greetings from the audience someone has to let through (#668). */
	greetings: number;
	attendance: number;
	/** The oldest rehearsal without attendance. */
	attendanceUrl?: string;
	/** Date polls you haven't answered yet (#95); the only line here that isn't about a right. */
	polls: number;
	pollsUrl?: string;
	/** Parts you were asked to scan: gaps in "Fehlende Stimmen" and reports with the scanning team … */
	scans: number;
	/** … of which gaps in "Fehlende Stimmen". */
	gapScans: number;
	/** The Kummerkasten: answers to what you wrote, and for the Leitung new messages for them. */
	kummerAnswers: number;
	kummerInbox: number;
}

/**
 * What's waiting for the people who look after things, only counted for those who may act on
 * it: "Wartet auf dich" on the start page and the counts on the workspace tabs (#139). All of
 * it comes from the cached sheet and calendar, so it costs no extra Google request.
 */
export async function openWork(locals: App.Locals): Promise<OpenWork | null> {
	const open = await gather(locals);
	if (!open) return null;
	return {
		reports: open.reports.length + open.wishedScans.length + open.offers.length,
		wishes: open.wishes.length,
		requests: open.requests.length,
		newcomers: open.newcomers.length,
		loans: open.loans.length,
		instruments: open.instruments.length,
		duties: open.duties.length,
		website: open.website.length,
		photos: open.photos + open.stories,
		greetings: open.greetings.reduce((sum, { count }) => sum + count, 0),
		attendance: open.untaken.length,
		attendanceUrl: open.untaken[0] ? attendanceUrl(open.untaken[0].id) : undefined,
		polls: open.polls.length,
		pollsUrl: open.polls.length === 1 ? `/termine/${open.polls[0].id}` : '/termine',
		scans: open.gapScans + open.reportScans,
		gapScans: open.gapScans,
		kummerAnswers: open.kummer.answers,
		kummerInbox: open.kummer.inbox
	};
}

/** One thing waiting for someone, on the "Zu erledigen" list (#185). */
export interface OpenItem {
	kind: 'report' | 'wish' | 'request' | 'newcomer' | 'loan' | 'instrument' | 'duty' | 'website' | 'photo' | 'greeting' | 'attendance' | 'poll' | 'scans' | 'kummerAnswers' | 'kummerInbox';
	/** What it is about: the piece, the wish, the person, the rehearsal. */
	title: string;
	/** What to do or what's wrong, short. */
	detail?: string;
	/** "2026-11-19": when it was reported or asked, when it's due. */
	date?: string;
	/** Where it's done. */
	href: string;
	/** For the rows that stand for several things, e.g. parts to scan. */
	count?: number;
}

/**
 * Everything waiting for this person, one row each where the sheet names it (reports, ideas for the app,
 * access requests, rented music, rehearsals without attendance, date polls), and one row for
 * the parts to scan and the Kummerkasten. The same reads and the same rights as openWork.
 */
export async function openItems(locals: App.Locals): Promise<OpenItem[]> {
	const open = await gather(locals);
	if (!open) return [];
	const day = (iso: string) => iso.slice(0, 10) || undefined;
	return [
		...open.offers.map((offer) => ({ kind: 'report' as const, title: offer.pieceName, detail: t.offers.todo(offer.part), date: day(offer.createdAt), href: '/meldungen' })),
		...open.reports.map((report) => ({
			kind: 'report' as const,
			title: report.pieceName || t.reports.toPiece,
			detail: reportSubject(report),
			date: day(report.reportedAt),
			href: '/meldungen'
		})),
		...open.wishedScans.map((report) => ({
			kind: 'report' as const,
			title: report.pieceName || t.reports.toPiece,
			detail: reportSubject(report),
			date: day(report.reportedAt),
			href: '/meldungen?ansicht=scannen'
		})),
		...open.requests.map((request) => ({ kind: 'request' as const, title: request.name || request.email, detail: request.email, date: day(request.requestedAt), href: '/admin' })),
		...open.newcomers.map((person) => ({ kind: 'newcomer' as const, title: person.name, detail: [person.instrument, person.orchestra].filter(Boolean).join(' · '), date: day(person.askedAt), href: '/admin/mitspielen' })),
		...open.wishes.map((wish) => ({ kind: 'wish' as const, title: wish.title, detail: wish.composer || undefined, date: day(wish.submittedAt), href: '/wuensche?art=funktion' })),
		...open.loans.map((loan) => ({ kind: 'loan' as const, title: loan.pieceName, detail: loan.from || undefined, date: loan.dueAt, href: '/leihmaterial' })),
		...open.instruments.map(({ loan, instrument }) => ({ kind: 'instrument' as const, title: instrumentName(instrument), detail: loan.wish ? t.lending.wish.short(loan.name, formatDay(loan.wish.due, config.locale)) : loan.name, date: loan.due, href: `/leihinstrumente/${instrument.id}` })),
		...open.duties.map((one) => ({ kind: 'duty' as const, title: one.eventTitle, detail: t.duties.places(one.free, one.needed), date: one.eventDay, href: `/kalender/${encodeURIComponent(one.eventId)}/dienste` })),
		...open.website.map(({ title, day, missing }) => ({ kind: 'website' as const, title, detail: missing.map(({ gap }) => t.concert.publish.gaps[gap]).join(', '), date: day, href: missing[0].href })),
		...(open.photos ? [{ kind: 'photo' as const, title: t.album.waiting(open.photos), count: open.photos, href: '/fotos/freigabe' }] : []),
		...(open.stories ? [{ kind: 'photo' as const, title: t.stories.waiting(open.stories), count: open.stories, href: '/fotos/geschichten' }] : []),
		...open.greetings.map(({ id, title, count }) => ({ kind: 'greeting' as const, title, detail: t.favourites.todo(count), count, href: `/kalender/${encodeURIComponent(id)}#lieblingsstueck` })),
		...open.untaken.map((event) => ({ kind: 'attendance' as const, title: event.displayTitle, date: day(event.start), href: attendanceUrl(event.id) })),
		...open.polls.map((poll) => ({ kind: 'poll' as const, title: poll.title, date: poll.deadline, href: `/termine/${poll.id}` })),
		...(open.gapScans ? [{ kind: 'scans' as const, title: t.home.todo.scans(open.gapScans), count: open.gapScans, href: '/fehlende-stimmen?meine' }] : []),
		...(open.reportScans ? [{ kind: 'scans' as const, title: t.home.todo.scans(open.reportScans), count: open.reportScans, href: '/meldungen?ansicht=scannen&meine' }] : []),
		...(open.kummer.answers ? [{ kind: 'kummerAnswers' as const, title: t.kummer.todoAnswers(open.kummer.answers), count: open.kummer.answers, href: '/kummerkasten?ansicht=meine' }] : []),
		...(open.kummer.inbox ? [{ kind: 'kummerInbox' as const, title: t.kummer.todoInbox(open.kummer.inbox), count: open.kummer.inbox, href: '/kummerkasten?ansicht=eingang' }] : [])
	];
}

const attendanceUrl = (eventId: string) => `/kalender/${encodeURIComponent(eventId)}/anwesenheit`;

/** What's open, read once per request (#347): the layout's tab counts and the page ask for the same. */
const gathered = new WeakMap<App.Locals, ReturnType<typeof read>>();

function gather(locals: App.Locals) {
	let open = gathered.get(locals);
	if (!open) gathered.set(locals, (open = read(locals)));
	return open;
}

/** What's open, for the counts and the list; only what this person may act on. */
async function read(locals: App.Locals) {
	const rights = locals.access.rights;
	const on = features();
	const reports = rights.has('stuecke.bearbeiten');
	const admin = rights.has('mitglieder.verwalten') && locals.auth === 'on';
	const attendance = on.attendance && rights.has('anwesenheit.erfassen') && locals.auth === 'on';
	const today = eventDay({ start: new Date().toISOString(), allDay: false }, config.timeZone);
	// Six reads from D1, side by side: one after the other they were six round trips on every page with counts.
	const [polls, kummer, instruments, duties, photos, website, newcomers, stories, greetings, offers] = await Promise.all([
		on.polls && locals.auth === 'on' ? unansweredPolls(locals, today).catch(() => []) : [],
		on.kummer ? unreadKummer(locals).catch(() => ({ answers: 0, inbox: 0 })) : { answers: 0, inbox: 0 },
		rights.has(LENDING_RIGHT) && locals.auth === 'on' ? dueInstruments(today) : [],
		rights.has(DUTY_RIGHT) && locals.auth === 'on' ? openDuties(today) : [],
		rights.has(ALBUM_RIGHT) && locals.auth === 'on' ? waitingPhotos() : 0,
		locals.auth === 'on' ? websiteGaps(locals, { urgent: true }).catch(() => null) : null,
		admin ? waitingNewcomers() : [],
		on.album && rights.has(ALBUM_RIGHT) && locals.auth === 'on' ? waitingStories() : 0,
		locals.auth === 'on' ? waitingGreetings(locals) : [],
		reports && locals.auth === 'on' ? waitingOffers().catch(() => []) : []
	]);
	if (!reports && !admin && !attendance && !polls.length && !kummer.answers && !kummer.inbox && !instruments.length && !duties.length && !photos && !stories && !greetings.length && !website?.length) return null;
	const [feedback, access, loans, taken, schedule, scans] = await Promise.all([
		getFeedback(),
		admin ? getAccessList() : null,
		reports && on.loans ? getLoans() : null,
		attendance ? getAttendance() : null,
		attendance ? getSchedule() : null,
		reports ? getScanTasks() : null
	]).catch(() => [null, null, null, null, null, null] as const);
	const me = normalizeEmail(locals.access.user?.email ?? '');
	// Recent rehearsals nobody has taken attendance for yet (#120), oldest first.
	let untaken =
		taken && schedule?.ok
			? schedule.events.filter(
					(event) =>
						(event.type === 'probe' || event.type === 'generalprobe') &&
						event.past &&
						event.daysUntil >= -ATTENDANCE_DAYS &&
						!taken.byEvent.get(event.id)?.size
				)
			: [];
	// Attendance limited to some orchestras (#305): only their rehearsals wait for this person.
	if (untaken.length && locals.access.scopes?.has('anwesenheit.erfassen')) {
		const library = await getLibrary().catch(() => null);
		untaken = library ? untaken.filter((event) => mayFor(locals.access, 'anwesenheit.erfassen', orchestraOf(library, event))) : [];
	}
	return {
		reports: reports ? (feedback?.reports.filter((report) => report.status === 'open') ?? []) : [],
		// Parts members uploaded, to be confirmed.
		offers,
		// Members' scan wishes nobody has planned yet: on the board, but waiting for a priority and someone to scan.
		wishedScans: reports ? (feedback?.reports.filter(isUnplannedWish) ?? []) : [],
		wishes: admin && on.wishes ? (feedback?.wishes.filter((wish) => wish.kind === 'feature' && wish.status === 'open') ?? []) : [],
		requests: admin ? (access?.requests ?? []) : [],
		newcomers,
		loans: loans ? urgentLoans(loans.loans, today) : [],
		instruments,
		duties,
		photos,
		stories,
		greetings,
		website: website ?? [],
		untaken,
		polls,
		// Parts to scan: gaps planned in "Fehlende Stimmen", and reports handed to the scanning team.
		gapScans: me && scans ? [...scans.values()].filter((task) => task.assignee === me && !task.done).length : 0,
		reportScans: me && reports ? (feedback?.reports.filter((report) => report.status === 'scan' && report.assignee === me).length ?? 0) : 0,
		kummer
	};
}

/** Lent instruments that are overdue, due soon or that someone wants to keep longer (#549), with the instrument; none without the store. */
async function dueInstruments(today: string) {
	try {
		const store = await lendingStore();
		if (!store) return [];
		const [loans, instruments] = await Promise.all([store.loans(), store.instruments()]);
		const byId = new Map(instruments.map((instrument) => [instrument.id, instrument]));
		return loansToLookAt(loans, today).flatMap((loan) => {
			const instrument = byId.get(loan.instrumentId);
			return instrument ? [{ loan, instrument }] : [];
		});
	} catch (cause) {
		console.error('Reading the instrument loans for the to-do list failed:', cause);
		return [];
	}
}

/** Photos waiting for approval (#66); none without the store. */
async function waitingPhotos(): Promise<number> {
	try {
		return (await (await albumStore())?.pendingCount()) ?? 0;
	} catch (cause) {
		console.error('Counting the photos waiting for approval failed:', cause);
		return 0;
	}
}

/** Dates within two weeks whose duties still have free places; none without the store. */
async function openDuties(today: string) {
	try {
		const store = await dutyStore();
		if (!store) return [];
		const [slots, takes] = await Promise.all([store.slots(), store.takes()]);
		return urgentDuties(slots, takes, today).map((one) => ({ ...one, needed: slots.filter((slot) => slot.eventId === one.eventId).reduce((sum, slot) => sum + slot.needed, 0) }));
	} catch (cause) {
		console.error('Reading the Dienste for the to-do list failed:', cause);
		return [];
	}
}

/** The counts by page, for tabs and menus: only pages with something open. */
export function countsByPage(work: OpenWork | null): Record<string, number> {
	if (!work) return {};
	const counts: Record<string, number> = { '/meldungen': work.reports + work.scans - work.gapScans, '/wuensche': work.wishes, '/admin': work.requests + work.newcomers, '/leihmaterial': work.loans, '/leihinstrumente': work.instruments, '/dienste': work.duties, '/website': work.website, '/fotos': work.photos, '/fehlende-stimmen': work.gapScans, '/kummerkasten': work.kummerAnswers + work.kummerInbox };
	return Object.fromEntries(Object.entries(counts).filter(([, count]) => count > 0));
}
