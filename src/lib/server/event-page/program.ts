import { error, fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import { formText } from '#lib/server/feedback.ts';
import { currentProgramAvailable, currentProgramStatus, isCurrentConcert, NoProgramFolderError, syncCurrentProgram } from '#lib/server/current-program.ts';
import { getLibrary, isPastConcert, programsOf, type Library, type LibraryConcert } from '#lib/server/library.ts';
import { pickOrchestra, programLabel, programScopes, sameOrchestra } from '#lib/repertoire/orchestras.ts';
import { onlyGuests, performerNames } from '#lib/repertoire/ensembles.ts';
import { orchestra as deployment } from '#lib/server/env.ts';
import { joinList, splitList } from '#lib/repertoire/lists.ts';
import { fuzzyDateKey } from '#lib/repertoire/dates.ts';
import { getRehearsalPlan, getRepertoire } from '#lib/server/repertoire.ts';
import { requireRight } from '#lib/server/auth/index.ts';
import { releaseMail } from '#lib/server/audience.ts';
import { publicDetails, publishedIds, readDetails, setPublicDetails, setPublished } from '#lib/server/public-concerts.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { readTab, refreshAfterWrite, SheetLayoutError, updateRecord } from '#lib/server/sheet-writes.ts';
import { findConcertRow } from '#lib/repertoire/sheet.ts';
import { concertVersion } from '#lib/server/archive.ts';
import { deletePreview } from '#lib/server/archive-delete.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';
import { eventCheck, openWishes } from './check.ts';
import { programInstrumentation } from './instrumentation.ts';

/** The archive concert's form, for those who keep the archive: its row as it is now. */
export async function archiveEdit(concert: LibraryConcert, locals: App.Locals) {
	const sheet = concert.sheet;
	if (!sheet || !locals.access.rights.has('archiv.bearbeiten')) return null;
	const repertoire = await getRepertoire();
	const row = repertoire.ok ? findConcertRow(repertoire.repertoire.tables.concerts, sheet) : undefined;
	if (!row) return null;
	return {
		values: { title: sheet.title, date: sheet.date ? fuzzyDateKey(sheet.date) : sheet.dateText, location: sheet.location ?? '', orchestra: sheet.orchestra ?? '' },
		version: concertVersion(row),
		orchestras: config.orchestras,
		// What deleting it takes along; null while the calendar can't say whether it still has it.
		remove: await deletePreview(concert)
	};
}

/**
 * The concert's programme as its page shows it: per orchestra, with what planners need beside it
 * (the check, the Drive folder, the website, who plays along).
 */
export async function eventProgram(id: string, concert: LibraryConcert | undefined, event: ShownEvent | undefined, library: Library, locals: App.Locals, url: URL) {
	const items = concert?.program ?? [];
	const partners = concert?.partners ?? [];
	const scopes = concert ? programScopes(concert.orchestras, partners.map((partner) => partner.shortName)) : [];
	const several = scopes.length > 1;
	const editUrl = (orchestra: string | undefined) =>
		`/kalender/${encodeURIComponent(id)}/programm${orchestra && several ? `?orchester=${encodeURIComponent(orchestra)}` : ''}`;
	// For several orchestras: the editor's tab for pieces they play together.
	const together = several ? scopes.at(-1) : undefined;
	// "01 | Aktuelles Programm" in Drive (#60), for upcoming concerts once Drive may be written to.
	const showDrive = locals.access.rights.has('programme.bearbeiten') && !!concert && currentProgramAvailable() && !isPastConcert(concert, library.today);
	return {
		items,
		// One per orchestra that plays the concert, each with its own programme and Drive folder;
		// what they play together after, its pieces in each of their folders.
		groups: (concert ? programsOf(concert) : [{ orchestra: undefined, joint: false, items }]).map((group) => ({
			orchestra: group.orchestra ?? '',
			// Guests by their full name: "Programm Kammerchor Unna", "Gemeinsam: EO + Kammerchor Unna".
			label: group.orchestra ? programLabel(group.orchestra, (short) => performerNames(short, partners)[0] ?? short) : '',
			joint: group.joint,
			items: group.items,
			editUrl: editUrl(group.orchestra),
			// Guests have no Drive folder here.
			drive: showDrive && !group.joint && !onlyGuests(group.orchestra, partners)
				? {
						...currentProgramStatus(concert!, library, group.orchestra),
						orchestra: group.orchestra ?? concert!.title,
						next: isCurrentConcert(concert!, library, group.orchestra)
					}
				: null
		})),
		canEdit: locals.access.rights.has('programme.bearbeiten') && !!concert?.sheet,
		// The full set of parts to print (#195), for whoever looks after the music.
		canPrintSet: locals.access.rights.has('stuecke.bearbeiten'),
		// Where to add pieces the orchestras play together, while there are none yet.
		jointUrl: together && !concert!.program.some((item) => sameOrchestra(item.orchestra, together)) ? editUrl(together) : undefined,
		jointLabel: together ?? '',
		jointNames: together ? performerNames(together, partners) : [],
		// For whoever plans programmes; it reads every piece's parts.
		instrumentation:
			locals.access.rights.has('programme.bearbeiten') && items.length
				? await programInstrumentation(
						items.filter((item) => !onlyGuests(item.orchestra, partners)),
						library,
						concert?.orchestra
					)
				: null,
		saved: url.searchParams.has('gespeichert'),
		sheet: library.sheet,
		sharedFrom: concert?.sharedFrom,
		sharedWith: concert?.sharedWith ?? [],
		// For planners: open piece wishes for this concert or any time, shown in the editor.
		suggestions: locals.access.rights.has('programme.bearbeiten') && concert?.sheet ? await openWishes(concert.sheet.ref) : 0,
		check: locals.access.rights.has('programme.bearbeiten') ? await eventCheck(concert, event, library, await getRehearsalPlan()) : null,
		// How the Drive sync after saving in the editor went.
		driveAuto: showDrive ? url.searchParams.get('drive') : null,
		// On the orchestra's website (#197): whether this concert is in the public feed; null for those who can't change it.
		published: concert && locals.access.rights.has('programme.bearbeiten') ? (await publishedIds()).has(concert.id) : null,
		// What the website shows with it: texts, where to get tickets.
		publicDetails: concert && locals.access.rights.has('programme.bearbeiten') ? ((await publicDetails()).get(concert.id) ?? {}) : null,
		// Who plays it: our orchestras ("Orchester"), those we give it with ("Mitwirkende"), and who organises it when it isn't us.
		ours: concert?.orchestras ?? [],
		partners: partners.map(({ name, kind, conductor, website }) => ({ name, kind, conductor, website })),
		organizer: concert?.organizer?.name,
		// For planners: the form to change both, from the "Ensembles" tab and free names.
		partnerForm:
			concert?.sheet && locals.access.rights.has('programme.bearbeiten')
				? {
						// Our own orchestras, written to "Orchester" like the sheet's dropdown does.
						orchestras: config.orchestras,
						ours: concert.orchestras,
						ensembles: library.ensembles.map(({ shortName, name }) => ({ shortName, name })),
						chosen: partners.filter((partner) => library.ensembles.some((e) => e.shortName === partner.shortName)).map((partner) => partner.shortName),
						others: joinList(partners.filter((partner) => !library.ensembles.some((e) => e.shortName === partner.shortName)).map((partner) => partner.name)),
						organizer: concert.organizer?.shortName ?? '',
						us: deployment().name
					}
				: null
	};
}

/** In or out of the public feed for the orchestra's website (#197), upcoming or for the Chronik. */
export async function savePublished(id: string, request: Request, locals: App.Locals) {
	requireRight(locals, 'programme.bearbeiten');
	const concert = (await getLibrary()).concertsById.get(id);
	if (!concert) error(404, t.messages.noEvent);
	const published = (await request.formData()).get('published') === 'on';
	await setPublished(concert.id, published);
	return { publishSaved: published };
}

/** Sends the mail about a concert to everyone who asked for one on the website. */
export async function saveAudienceMail(id: string, locals: App.Locals) {
	requireRight(locals, 'programme.bearbeiten');
	const library = await getLibrary();
	const event = library.concertsById.get(id)?.event;
	if (!event) error(404, t.messages.noEvent);
	return releaseMail(event, library);
}

/** The text and ticket details the website shows with a published concert (#197). */
export async function savePublicDetails(id: string, request: Request, locals: App.Locals) {
	requireRight(locals, 'programme.bearbeiten');
	const concert = (await getLibrary()).concertsById.get(id);
	if (!concert) error(404, t.messages.noEvent);
	const { details, badLink } = readDetails(await request.formData());
	if (badLink) return fail(400, { publicDetailsError: t.concert.publish.badLink });
	await setPublicDetails(concert.id, details);
	return { publicDetailsSaved: true };
}

/** Who we give the concert with ("Mitwirkende") and who organises it ("Veranstalter"), in "Konzerte". */
export async function savePartners(id: string, request: Request, locals: App.Locals) {
	requireRight(locals, 'programme.bearbeiten');
	const concert = (await getLibrary()).concertsById.get(id);
	if (!concert?.sheet) error(404, t.messages.noEvent);
	const data = await request.formData();
	const chosen = data.getAll('partner').map(String);
	const partners = joinList(splitList([...chosen, formText(data, 'others')].join(', ')).slice(0, 20));
	const organizer = formText(data, 'organizer').slice(0, 200);
	// Our orchestras only when the form offered them; in the configured order, "EO, A".
	const ticked = new Set(data.getAll('orchestra').map(String));
	const own = data.has('ours') ? { orchestra: joinList(config.orchestras.filter((name) => ticked.has(name))) } : {};
	try {
		const concerts = await readTab('concerts');
		const row = findConcertRow(concerts, concert.sheet);
		if (!row) return fail(409, { partnersError: t.editor.notInSheet });
		await updateRecord('concerts', concerts, row.row, { ...own, partners, organizer });
		await refreshAfterWrite();
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { partnersError: t.partners.needsSetup });
		const { status, message } = notSaved('Saving guest ensembles', cause, t.messages.sheetFailed);
		return fail(status, { partnersError: message });
	}
	return { partnersSaved: true };
}

/** Puts the programme's pieces into "01 | Aktuelles Programm" and takes the others out (#60). */
export async function syncProgramFolder(id: string, request: Request, locals: App.Locals) {
	requireRight(locals, 'programme.bearbeiten');
	if (!currentProgramAvailable()) error(404, t.messages.noEvent);
	const library = await getLibrary();
	const concert = library.concertsById.get(id);
	if (!concert) error(404, t.messages.noEvent);
	// Which orchestra's programme, for a concert several play; the card shows the answer.
	const orchestra = pickOrchestra(concert.orchestras, formText(await request.formData(), 'orchestra'));
	const currentProgramOrchestra = orchestra ?? '';
	try {
		return { currentProgram: await syncCurrentProgram(concert, library, orchestra), currentProgramOrchestra };
	} catch (cause) {
		if (cause instanceof NoProgramFolderError) return fail(409, { currentProgramError: t.currentProgram[cause.reason], currentProgramOrchestra });
		console.error('Syncing the current programme failed:', cause);
		return fail(503, { currentProgramError: t.currentProgram.failed, currentProgramOrchestra });
	}
}
