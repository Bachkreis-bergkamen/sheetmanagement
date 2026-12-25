import { error } from '@sveltejs/kit';
import { audienceMail } from '#lib/server/audience.ts';
import { features } from '#lib/server/env.ts';
import { getLibrary, isPastConcert, namedItem, orchestraOf } from '#lib/server/library.ts';
import { getRehearsalPlan } from '#lib/server/repertoire.ts';
import { tripLink } from '#lib/server/trips.ts';
import { dutyLink } from '#lib/server/duties.ts';
import { photosForDate } from '#lib/server/photos.ts';
import { albumLink } from '#lib/server/album.ts';
import { editArchiveConcert } from '#lib/server/archive.ts';
import { deleteArchiveConcert } from '#lib/server/archive-delete.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import type { Actions, PageServerLoad } from './$types';
import * as t from '#lib/i18n/texts.ts';
import { eventAttendance } from '#lib/server/event-page/attendance.ts';
import { dateForm, orchestraChoice, saveDate, saveOrchestras } from '#lib/server/event-page/dates.ts';
import { archiveEdit, eventProgram, savePartners, saveAudienceMail, savePublicDetails, savePublished, syncProgramFolder } from '#lib/server/event-page/program.ts';
import { eventOpenRehearsal, saveOpenRehearsal } from '#lib/server/event-page/open-rehearsal.ts';
import { eventRehearsalNote, saveRehearsalNote } from '#lib/server/event-page/rehearsal-note.ts';
import { answerEvent, eventSignups, withdrawAnswer } from '#lib/server/event-page/signups.ts';
import { eventDateInfo, saveDateInfo } from '#lib/server/date-info.ts';
import { changeGreeting, eventFavourites } from '#lib/server/favourites.ts';
import { eventInvite, visitorPage } from '#lib/server/event-page/invite.ts';
import { plainText } from '#lib/events/plain-text.ts';

const mapUrl = (location: string | undefined) =>
	location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}` : undefined;

export const load: PageServerLoad = async ({ params, locals, url }) => {
	const library = await getLibrary();
	const schedule = library.schedule;
	const event = schedule.ok ? schedule.byId.get(params.id) : undefined;
	// Concerts from the sheet: from the orchestra's history, or no longer in the calendar.
	const concert = library.concertsById.get(params.id);

	if (!event && !concert) {
		if (!schedule.ok) error(503, t.messages.calendarUnavailable);
		error(404, t.messages.noEvent);
	}

	const program = await eventProgram(params.id, concert, event, library, locals, url);

	if (!event) {
		const { title, label, dateText, location, orchestra } = concert!;
		return {
			kind: 'archive' as const,
			archive: { title, label, dateText, location, orchestra },
			archiveEdit: await archiveEdit(concert!, locals),
			mapUrl: mapUrl(location),
			visitorPage: await visitorPage(concert!.id, library),
			program,
			favourites: await eventFavourites(concert, locals),
			// Its photos and impressions (#66), also for concerts long before the calendar.
			album: await albumLink(locals, 'termin', concert!.id, isPastConcert(concert!, library.today))
		};
	}

	const lookup = (id: string) => (schedule.ok ? schedule.byId.get(id) : undefined);
	// A rehearsal is for the orchestras its title names, else those of the concert it prepares for.
	const orchestra = orchestraOf(library, event);
	// The rehearsal plan (#65): what's rehearsed when, edited per concert.
	const plan = await getRehearsalPlan();
	const planned = (id: string) => (plan?.byEvent.get(id) ?? []).map((entry) => namedItem(library, entry.pieceName, entry.notes));
	const planConcert = event.type === 'konzert' ? event : event.concertId ? lookup(event.concertId) : undefined;
	const canPlan = locals.access.rights.has('programme.bearbeiten') && !!planConcert?.rehearsalIds.length;
	// The "Planung" view (concerts only): for those who plan the programme or take attendance.
	const rights = locals.access.rights;
	const on = features();
	const lastRehearsal = event.rehearsalIds
		.map(lookup)
		.filter((e): e is ShownEvent => !!e && e.daysUntil <= 0)
		.at(-1);
	const takesAttendance = on.attendance && rights.has('anwesenheit.erfassen');
	const planning =
		event.type === 'konzert' && (rights.has('programme.bearbeiten') || takesAttendance)
			? {
					printUrl: program.items.length ? `/kalender/${encodeURIComponent(event.id)}/drucken` : undefined,
					reportUrl:
						program.items.length && rights.has('programme.bearbeiten') && on.musicReport
							? `/kalender/${encodeURIComponent(event.id)}/drucken?art=musikfolge`
							: undefined,
					attendanceUrl:
						lastRehearsal && takesAttendance
							? { href: `/kalender/${encodeURIComponent(lastRehearsal.id)}/anwesenheit`, label: lastRehearsal.date.long }
							: undefined
				}
			: null;
	return {
		kind: 'event' as const,
		planning,
		signups: await eventSignups(event, orchestra, locals),
		attendance: await eventAttendance(event, library, plan, locals),
		attendanceSaved: url.searchParams.has('anwesenheit'),
		// Concert tickets (docs/tickets-plan.md): the sale's setup and the door, for those who run them.
		tickets:
			event.type === 'konzert' && on.tickets
				? {
						manageUrl: rights.has('karten.verwalten') ? `/kalender/${encodeURIComponent(event.id)}/karten` : undefined,
						doorUrl: rights.has('karten.einlass') && !event.past ? `/einlass/${encodeURIComponent(event.id)}` : undefined
					}
				: null,
		// Planners add a rehearsal for an upcoming concert from its page: the form on /kalender, filled in.
		addRehearsalUrl:
			event.type === 'konzert' && !event.past && rights.has('termine.planen') ? `/kalender?neu=probe&konzert=${encodeURIComponent(event.id)}#termin` : undefined,
		rehearsalNote: await eventRehearsalNote(event, schedule.ok ? schedule.events : [], locals),
		// Whether the website invites anyone to come and try it.
		// The mail to those who asked on the website to hear about concerts, for planners.
		audience: program.published ? await audienceMail(event, library).catch(() => null) : null,
		openRehearsal: await eventOpenRehearsal(event, orchestra, locals),
		event: { ...event, description: plainText(event.description) },
		rehearsals: event.rehearsalIds
			.map(lookup)
			.filter((e): e is ShownEvent => !!e)
			.map((rehearsal) => ({ ...rehearsal, planned: planned(rehearsal.id).map(({ title, pieceId }) => ({ title, pieceId })) })),
		rehearsalPlan: {
			items: event.type === 'konzert' ? [] : planned(event.id),
			editUrl: canPlan ? `/kalender/${encodeURIComponent(planConcert!.id)}/probenplan` : undefined,
			// The member's parts for this rehearsal (#115): planned pieces, else the whole programme.
			partsUrl:
				event.type !== 'konzert' && !event.past && (planned(event.id).length || library.concertsById.get(planConcert?.id ?? '')?.program.length)
					? `/meine-noten?probe=${encodeURIComponent(event.id)}`
					: undefined
		},
		concert: event.concertId ? lookup(event.concertId) : undefined,
		// When to be there, what to wear and bring (#570).
		dateInfo: await eventDateInfo(event, locals),
		// The picture and text to invite friends and family with (#608).
		invite: await eventInvite(event, library),
		visitorPage: await visitorPage(event.id, library),
		// The Konzert- or Probenfahrt this date belongs to (#334).
		trip: await tripLink(locals, event.id),
		// Its Dienste (#298): free places, and the viewer's own.
		duties: await dutyLink(locals, event),
		// Who of its players may not be shown in photos and videos (#299), for those who see who comes.
		photos: await photosForDate(event, orchestra, locals, library.today),
		// Its photos and impressions (#66), once it has begun.
		album: await albumLink(locals, 'termin', event.id, event.daysUntil <= 0),
		orchestras: orchestraChoice(event, orchestra, locals),
		editing: dateForm(event, schedule.ok ? schedule.events : [], orchestra, locals),
		mapUrl: mapUrl(event.location),
		// The audience's favourite piece and their greetings (#668), from the day after.
		favourites: event.type === 'konzert' ? await eventFavourites(concert, locals) : null,
		program
	};
};

export const actions: Actions = {
	/** An archive concert's name, day, place and orchestras. */
	editArchive: async ({ request, locals, params }) => editArchiveConcert(locals, params.id, await request.formData()),
	deleteArchive: async ({ request, locals, params }) => deleteArchiveConcert(locals, params.id, await request.formData()),
	answer: ({ request, locals, params }) => answerEvent(params.id, request, locals),
	withdraw: ({ locals, params }) => withdrawAnswer(params.id, locals),
	publish: ({ request, locals, params }) => savePublished(params.id, request, locals),
	publicDetails: ({ request, locals, params }) => savePublicDetails(params.id, request, locals),
	audienceMail: ({ locals, params }) => saveAudienceMail(params.id, locals),
	partners: ({ request, locals, params }) => savePartners(params.id, request, locals),
	editEvent: ({ request, locals, params }) => saveDate(params.id, request, locals),
	orchestras: ({ request, locals, params }) => saveOrchestras(params.id, request, locals),
	currentProgram: ({ request, locals, params }) => syncProgramFolder(params.id, request, locals),
	dateInfo: ({ request, locals, params }) => saveDateInfo(params.id, request, locals),
	openRehearsal: ({ request, locals, params }) => saveOpenRehearsal(params.id, request, locals),
	greeting: ({ request, locals, params }) => changeGreeting(params.id, request, locals),
	rehearsalNote: ({ request, locals, params }) => saveRehearsalNote(params.id, request, locals)
};
