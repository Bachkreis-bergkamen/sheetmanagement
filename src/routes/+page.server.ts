import { askedDates, getLibrary, namedItem, shownDates } from '#lib/server/library.ts';
import { getRehearsalNotes, getRehearsalPlan } from '#lib/server/repertoire.ts';
import { currentRehearsalNote } from '#lib/notes/rehearsal-notes.ts';
import { concertDay } from '#lib/server/concert-day.ts';
import { isDemo } from '#lib/server/env.ts';
import { offeredYear } from '#lib/server/my-year.ts';
import { myAnswers } from '#lib/server/signups.ts';
import { albumRecall, rememberedConcert } from '#lib/server/start-memories.ts';
import { openWork } from '#lib/server/todo.ts';
import { myBuddies } from '#lib/server/buddies.ts';
import { openDutiesFor } from '#lib/server/duties.ts';
import { config } from '#lib/config/index.ts';
import { formatDay } from '#lib/events/format.ts';
import { today } from '#lib/server/members.ts';
import { homeNews } from '#lib/server/archive-news.ts';
import { allDateInfo } from '#lib/server/date-info.ts';
import { timed } from '#lib/server/timing.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	// Everything starts at once (#349): the cached sheet and calendar, and the reads from D1, which
	// used to wait for the library first. The Dienste only wait for the dates to filter them by.
	// A member's next rehearsal is one of their own orchestras, also when they plan everyone's. So is
	// their next concert; only without one, another orchestra's is shown, and that asks for no answer.
	const libraryRead = timed(locals, 'library', getLibrary());
	const seenRead = libraryRead.then(async (library) => {
		const [shown, asked] = await timed(locals, 'shown', Promise.all([shownDates(library, locals), askedDates(library, locals)]));
		return { shown, asked, upcoming: library.schedule.ok ? library.schedule.events.filter((event) => !event.past && shown(event)) : [] };
	});
	const helpRead = locals.access.user
		? timed(locals, 'duties', openDutiesFor(seenRead.then(({ upcoming }) => new Set(upcoming.map((event) => event.id))), locals.access.user.email, today()))
		: [];
	// "Neu im Archiv": what was put in Drive lately, the member's own parts first.
	const newsRead = libraryRead.then((library) => timed(locals, 'news', homeNews(library, locals))).catch((error) => {
		console.error('Reading what is new in the archive failed:', error);
		return { pieces: [] };
	});
	const answersRead = timed(locals, 'answers', myAnswers(locals));
	// "Wie war's?" after a concert or trip (#617), and a concert on this day years ago (#619).
	const recallRead = Promise.all([libraryRead, answersRead]).then(([library, answers]) => timed(locals, 'recall', albumRecall(library, locals, answers)));
	const rememberedRead = libraryRead.then((library) => rememberedConcert(library, locals));
	const [library, { shown, asked, upcoming }, open, plan, notes, answers, wanted, news, info, recall, remembered, buddies] = await Promise.all([
		libraryRead,
		seenRead,
		timed(locals, 'work', openWork(locals)),
		timed(locals, 'plan', getRehearsalPlan()),
		timed(locals, 'notes', getRehearsalNotes()),
		answersRead,
		helpRead,
		newsRead,
		timed(locals, 'info', allDateInfo()),
		recallRead,
		rememberedRead,
		// Who is there for a new member, and whom one looks after (#667).
		myBuddies(locals)
	]);
	const result = library.schedule;
	if (!result.ok)
		return { calendar: result.reason, nextConcert: null, nextRehearsal: null, rehearsalFor: undefined, rehearsalParts: undefined, rehearsing: [], program: [], lastNote: null, todo: open, answers: null, concertAsks: false, help: [], news, info: {}, today: null, lookBack: null, recall, remembered, buddies };

	const concerts = upcoming.filter((event) => event.type === 'konzert');
	const soonest = concerts.find(asked) ?? concerts[0] ?? null;
	// The demo shows the day of the concert with ?konzerttag, since its concert is always weeks away.
	const nextConcert = soonest && isDemo() && url.searchParams.has('konzerttag') ? { ...soonest, daysUntil: 0 } : soonest;
	const nextRehearsal = upcoming.find((event) => (event.type === 'probe' || event.type === 'generalprobe') && asked(event)) ?? null;
	const program = nextConcert
		? (library.concertsById.get(nextConcert.id)?.program ?? []).map(({ title, pieceId }) => ({ title, pieceId }))
		: [];
	// What's on at the next rehearsal, from the rehearsal plan, linked to the pieces.
	const rehearsing = nextRehearsal
		? (plan?.byEvent.get(nextRehearsal.id) ?? []).map((entry) => {
				const { title, pieceId } = namedItem(library, entry.pieceName);
				return { title, pieceId };
			})
		: [];
	// "Meine Noten" for the rehearsal: the planned pieces, else the programme it prepares for.
	const rehearsalConcert = nextRehearsal?.concertId ? library.concertsById.get(nextRehearsal.concertId) : undefined;
	const rehearsalParts =
		nextRehearsal && (rehearsing.length || rehearsalConcert?.program.length) ? `/meine-noten?probe=${encodeURIComponent(nextRehearsal.id)}` : undefined;
	// What the last rehearsal left to practise (#145), until the next one is over too.
	const last = currentRehearsalNote(
		result.events.filter((event) => (event.type === 'probe' || event.type === 'generalprobe') && shown(event)),
		notes.byEvent
	);
	// Dienste within two weeks where help is wanted (#196): free places, or one someone hands on.
	const help = wanted
		.filter((one) => one.free || one.offered)
		.map((one) => ({ id: one.eventId, title: one.eventTitle, day: formatDay(one.eventDay, config.locale), free: one.free, offered: one.offered, href: one.href }));
	const lastNote =
		last && (last.note.practise || last.note.next)
			? { url: `/kalender/${encodeURIComponent(last.event.id)}`, date: last.event.date.long, practise: last.note.practise, next: last.note.next }
			: null;
	const concertToday = await concertDay(nextConcert, {
		mine: !!nextConcert && asked(nextConcert),
		answer: nextConcert ? answers?.[nextConcert.id] : undefined,
		info: nextConcert ? info.get(nextConcert.id) : undefined,
		seen: result.events.filter(asked),
		email: locals.access.user?.email
	});
	return {
		calendar: 'ok' as const,
		lastNote,
		nextConcert,
		nextRehearsal,
		rehearsalFor: rehearsalConcert?.title,
		rehearsalParts,
		rehearsing,
		program,
		todo: open,
		help,
		news,
		// When to be there, what to wear and bring on the two dates shown (#570).
		info: Object.fromEntries([nextRehearsal, nextConcert].flatMap((event) => (event && info.has(event.id) ? [[event.id, info.get(event.id)!]] : []))),
		// On the day of a concert the member plays: its stations, for the first card.
		today: concertToday,
		// "Bist du dabei?" right on the cards: the member's answers, null without sign-ups.
		answers,
		// The concert of another orchestra, shown without the question.
		concertAsks: !!nextConcert && asked(nextConcert),
		// Around New Year: the member's own look back (#592), from what is loaded here anyway.
		lookBack: offeredYear(library, answers),
		recall,
		remembered,
		buddies
	};
};
