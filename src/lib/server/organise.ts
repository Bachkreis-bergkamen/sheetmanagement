import { accessFor, type Right } from '#lib/access/access.ts';
import type { IconName } from '#lib/components/Icon.svelte';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';
import type { Answer } from '#lib/signups/signups.ts';
import { countTodo, firstTodo } from '#lib/todo.ts';
import { DUTY_RIGHT } from './duties.ts';
import { features } from './env.ts';
import { openWishes } from './event-page/check.ts';
import { getLibrary, orchestraOf, shownDates } from './library.ts';
import { today } from './members.ts';
import { signupsIfOn } from './signups.ts';
import { openItems } from './todo.ts';

/**
 * The organisers' dashboard (/verwaltung): the first things waiting, the next rehearsal and
 * concert with who comes and the tools for them, and shortcuts for what is added most often.
 * Everything links straight to the page where it's done, and only what this person may do shows.
 */

/** Rows of open work on the dashboard; the rest is on "Zu erledigen". */
const SHOWN_ITEMS = 5;

/** A link with its label: a tool of a date, or a shortcut. */
export interface OrganiseLink {
	href: string;
	label: string;
	icon: IconName;
}

export async function organiserDashboard(locals: App.Locals) {
	// The areas below work without either, so a failed read leaves only its own part out.
	const [items, dates] = await Promise.all([
		openItems(locals).catch((cause) => {
			console.error('Reading the open work for the dashboard failed:', cause);
			return [];
		}),
		nextDates(locals).catch((cause) => {
			console.error('Reading the next dates for the dashboard failed:', cause);
			return null;
		})
	]);
	return { items: firstTodo(items, SHOWN_ITEMS), open: countTodo(items), dates, shortcuts: shortcuts(locals), today: today() };
}

/** The next rehearsal and the next concert, whichever comes first on top; null while the calendar can't be read. */
export async function nextDates(locals: App.Locals) {
	const library = await getLibrary();
	if (!library.schedule.ok) return null;
	const [shown, signups] = await Promise.all([shownDates(library, locals), signupsIfOn()]);
	const ahead = library.schedule.events.filter((event) => !event.past && shown(event));
	const next = [ahead.find((event) => event.type === 'konzert'), ahead.find((event) => event.type === 'probe' || event.type === 'generalprobe')];
	const concert = library.concerts.find((one) => one.id === next[0]?.id);
	const wishes = concert?.sheet
		? await openWishes(concert.sheet.ref).catch((cause) => {
				console.error('Reading the piece wishes for the dashboard failed:', cause);
				return 0;
			})
		: 0;
	return next
		.filter((event): event is ShownEvent => !!event)
		.sort((a, b) => a.start.localeCompare(b.start))
		.map((event) => {
			// A right held for some orchestras only (#305) counts for their dates.
			const { rights } = accessFor(locals.access, orchestraOf(library, event));
			const answers = signups && rights.has('anmeldungen.sehen') ? (signups.byEvent.get(event.id) ?? []) : null;
			const count = (answer: Answer) => answers?.filter((signup) => signup.answer === answer).length ?? 0;
			return { event, answers: answers?.length ? { yes: count('yes'), maybe: count('maybe'), no: count('no') } : null, tools: dateTools(event, rights, event.type === 'konzert' ? wishes : 0) };
		});
}

/**
 * What an organiser does for this date, one tap each; the same rights as the pages behind them
 * (#lib/pages.ts). A concert's open piece wishes sit beside its programme, where they're used.
 */
export function dateTools(event: Pick<ShownEvent, 'id' | 'type' | 'daysUntil' | 'concertId' | 'rehearsalIds'>, rights: ReadonlySet<Right>, wishes = 0): OrganiseLink[] {
	const on = features();
	const at = (id: string, page: string) => `/kalender/${encodeURIComponent(id)}/${page}`;
	const concert = event.type === 'konzert';
	const label = t.organise.tools;
	const tools: OrganiseLink[] = [];
	if (concert && rights.has('programme.bearbeiten')) tools.push({ href: at(event.id, 'programm'), label: label.programme, icon: 'edit' });
	if (concert && wishes && rights.has('programme.bearbeiten')) tools.push({ href: `${at(event.id, 'programm')}#vorschlaege`, label: t.organise.wishes(wishes), icon: 'bulb' });
	// The plan is kept per concert, for all its rehearsals.
	const planned = concert ? (event.rehearsalIds.length ? event.id : undefined) : event.concertId;
	if (planned && rights.has('programme.bearbeiten')) tools.push({ href: at(planned, 'probenplan'), label: label.rehearsalPlan, icon: 'calendar' });
	if (!concert && event.daysUntil <= 0 && on.attendance && rights.has('anwesenheit.erfassen')) tools.push({ href: at(event.id, 'anwesenheit'), label: label.attendance, icon: 'check' });
	if (concert && on.signups && rights.has('anmeldungen.sehen')) tools.push({ href: at(event.id, 'bestuhlung'), label: label.seating, icon: 'parts' });
	if (on.duties && rights.has(DUTY_RIGHT)) tools.push({ href: at(event.id, 'dienste'), label: label.duties, icon: 'users' });
	if (concert && on.tickets && rights.has('karten.verwalten')) tools.push({ href: at(event.id, 'karten'), label: label.tickets, icon: 'list' });
	return tools;
}

/** What is added most often, without the way through its page: the form there is open already. */
export function shortcuts(locals: App.Locals): OrganiseLink[] {
	if (locals.auth !== 'on') return [];
	const { rights } = locals.access;
	const label = t.organise.shortcut;
	return [
		...(rights.has('mitglieder.verwalten') ? [{ href: '/admin?einladen#einladen', label: label.invite, icon: 'link' as const }] : []),
		...(rights.has('termine.planen') ? [{ href: '/kalender?neu#termin', label: label.date, icon: 'plus' as const }] : []),
		...(features().parents && rights.has('eltern.informieren') ? [{ href: '/eltern/mitteilungen', label: label.notice, icon: 'bell' as const }] : [])
	];
}
