import { currentStatus, normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import type { WantedPart } from '#lib/feedback/feedback.ts';
import { shortDateLabel } from '#lib/repertoire/dates.ts';
import {
	commonInstruments,
	formatInstrument,
	formatInstruments,
	matchParts,
	parseInstruments,
	playableInstruments,
	playedParts,
	playingAt,
	sectionsOf,
	type InstrumentChoice,
	voiceName,
	wantedVoice
} from '#lib/music/my-parts.ts';
import { flexKey } from '#lib/music/flex-rows.ts';
import { partGlyph } from '#lib/music/instrument-glyph.ts';
import type { Part } from '#lib/music/types.ts';
import { audioParts, audioUrl } from '#lib/music/listen.ts';
import { partUrl } from '#lib/server/catalog.ts';
import { programPositions } from '#lib/rehearsals/plan.ts';
import { getLibrary, isPastConcert, type LibraryConcert, type ProgramItem } from '#lib/server/library.ts';
import { lastConcert, lastNoteFor, pickConcerts, programFor, saidAt } from '#lib/server/my-concerts.ts';
import { forOrchestra } from '#lib/music/flex-tables.ts';
import { getAccessList, getMusicConfig, getPartAssignments, getPieceNotes, getRehearsalNotes } from '#lib/server/repertoire.ts';
import { pickedAt } from '#lib/music/part-assignments.ts';
import { appliesTo, forConcert, notesOf } from '#lib/notes/piece-notes.ts';
import { signupsIfOn } from '#lib/server/signups.ts';
import { feedbackUser } from '#lib/server/feedback.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { scoredFor, standInParts } from '#lib/music/instrumentation.ts';
import { practiceListOf } from '#lib/server/practice-list.ts';
import { myAsks } from '#lib/server/rehearsal-asks.ts';
import { rehearsalOf, soonRehearsal } from './rehearsal.ts';

const PDF = 'application/pdf';
/** For signed-in members, PDFs open in the app's practice viewer (/ueben); Drive stays a link from there. */
const shown = (part: Part, viaLink?: boolean, viewer = false) => ({
	id: part.id,
	label: part.label,
	notes: part.notes,
	status: part.status,
	url: viewer && part.mimeType === PDF ? `/ueben/${encodeURIComponent(part.id)}` : partUrl(part.id, part.mimeType, viaLink),
	pdf: part.mimeType === PDF,
	glyph: partGlyph(part)
});

/** The member's parts for the next concerts, or for the rehearsal asked for in the URL. */
export async function myPartsView(locals: App.Locals, url: URL, remembered: string | undefined) {
	const [library, access, music, pieceNotes, assignments, signups, rehearsalNotes, practiceList] = await Promise.all([
		getLibrary(),
		getAccessList(),
		getMusicConfig(),
		getPieceNotes(),
		getPartAssignments(),
		signupsIfOn(),
		getRehearsalNotes(),
		practiceListOf(locals)
	]);
	const member = locals.access.user ? access?.membersByEmail.get(normalizeEmail(locals.access.user.email)) : undefined;
	const [askAt, rehearsal] = await Promise.all([
		myAsks(locals, library, member),
		rehearsalOf(library, url.searchParams.get('probe') ?? (url.searchParams.has('konzert') ? null : soonRehearsal(library, member)), member)
	]);
	const viewer = locals.auth === 'on' && !!member;
	/** Without a link in the sheet, the folder's first audio file is the Hörbeispiel: in the browser's player for members. */
	const audioHref = (parts: readonly Part[]) => {
		const audio = audioParts(parts)[0];
		return audio && (viewer ? audioUrl(audio.id) : partUrl(audio.id, audio.mimeType, locals.access.viaLink));
	};

	// What to show: asked for in the URL, else from "Mitglieder" (it follows members to every
	// device and the profile page edits it), else remembered in this browser.
	const text = url.searchParams.get('instrument') ?? member?.instrument ?? remembered ?? '';
	const choices = parseInstruments(text, config);

	const { shown: ahead, focus: next } = pickConcerts(library.concerts, library.today, url.searchParams.get('konzert'), member);
	// Between two seasons nothing ahead has a programme yet: the last concert's parts stay in reach.
	const last = rehearsal || ahead.some((concert) => programFor(concert, member).length) ? undefined : lastConcert(library.concerts, library.today, member);
	const concerts = last ? [last, ...ahead] : ahead;
	// It is what there is to play, so the page opens on it, unless the address asks for another.
	const focus = last && next?.id !== url.searchParams.get('konzert') ? last : next;
	// Notes from rehearsals (#125) for the member's instruments and this concert, newest first.
	const instruments = choices.map((choice) => choice.instrument);
	const notesFor = (item: ProgramItem, concert: LibraryConcert | undefined) => {
		const name = (item.pieceId ? library.piecesById.get(item.pieceId)?.sheet?.title : undefined) ?? item.title;
		const concertTitle = concert?.sheet?.title ?? concert?.title;
		return notesOf(pieceNotes.notes, name)
			.filter((note) => forConcert(note, concertTitle) && appliesTo(note, instruments, config))
			.map((note) => ({ text: note.text, section: note.section }));
	};
	// The part given with the answer to a date ("Geige II" of "Geige I & II"): only that one there.
	const email = member?.email ?? locals.access.user?.email;
	const playing = (...eventIds: (string | undefined)[]) => playingAt(choices, saidAt(signups, email, eventIds));
	/**
	 * Picking the part played at a concert, for those with more than one: written into their
	 * answer, as on the concert's page. Only while sign-ups are on and they can answer.
	 */
	const sections = sectionsOf(choices);
	const answering = feedbackUser(locals);
	const pickPart = (concert: LibraryConcert) => {
		const event = library.schedule.ok ? library.schedule.byId.get(concert.id) : undefined;
		if (!signups || !email || !answering || sections.length < 2 || !event || event.past) return null;
		const answer = signups.byEvent.get(concert.id)?.find((signup) => signup.email === normalizeEmail(email));
		// Answered: the part given with the answer. Not yet: their own pick for the whole concert (#505).
		const said = answer
			? parseInstruments(answer.instrument, config)
			: concert.sheet
				? pickedAt({ email, choices }, assignments.assignments, { piece: '', concerts: [concert.sheet.title, concert.sheet.ref] }, config).choices
				: [];
		const text = formatInstruments(said);
		return {
			sections,
			current: said.length && text !== formatInstruments(choices) ? (sections.find((name) => normalize(name) === normalize(text)) ?? text) : '',
			answered: !!answer
		};
	};
	/** Picking the part piece by piece (Geige I here, Geige II there): coming concerts in the sheet, for members with more than one. */
	const picksAt = (concert: LibraryConcert | undefined) => !!concert?.sheet && !!answering && sections.length > 1 && !isPastConcert(concert, library.today);
	const piecesOf = (items: ProgramItem[], concert: LibraryConcert | undefined, played: InstrumentChoice[], position = programPositions(items)) =>
		items.map((item) => {
			// With the table of the orchestra they play this piece in.
			const table = forOrchestra(music, item.orchestra ?? concert?.orchestra, member?.orchestras);
			const piece = item.pieceId ? library.piecesById.get(item.pieceId) : undefined;
			const parts = piece?.detail ? playedParts(piece.detail, item.movements, item.sections) : [];
			// The conductor's assignments first (#262), else the member's own pick for this piece.
			const { choices: chosen, locked } = pickedAt(
				{ email: member?.email, choices: played },
				assignments.assignments,
				{ piece: piece?.sheet?.title ?? item.title, concerts: concert?.sheet ? [concert.sheet.title, concert.sheet.ref] : [] },
				config
			);
			const picked = sectionsOf(chosen);
			return {
				pick:
					picksAt(concert) && piece?.sheet && !locked
						? { concert: concert!.id, current: picked.length === 1 && sections.includes(picked[0]) ? picked[0] : '' }
						: null,
				// "Bitte proben" (#615): what they asked for here; null where it can't be asked.
				ask: askAt(concert, item.pieceId),
				notes: notesFor(item, concert),
				position: position(item),
				title: item.title,
				subtitle: item.subtitle,
				pieceId: item.pieceId,
				hasMusic: parts.length > 0,
				recording: piece?.sheet?.recording ?? audioHref(piece?.detail?.parts ?? []),
				// Several Hörbeispiele (movements, versions) play on the piece's page, all of them.
				recordingCount: piece?.sheet?.recordings.length ?? 0,
				// One block per instrument the member plays, or per part assigned to them instead (#262).
				matches: chosen.map((choice) => {
					const match = parts.length ? matchParts(parts, choice, table) : { own: [], shared: [] };
					const show = (part: Part) => ({ ...shown(part, locals.access.viaLink, viewer), gap: gapFor(part, choice) });
					const standIns = standInParts(parts, choice, table, piece?.sheet?.instrumentation);
					return {
						label: formatInstrument(choice),
						// For reporting the part as missing (#306).
						instrument: choice.instrument,
						number: choice.numbers.length === 1 ? choice.numbers[0] : undefined,
						// In a flexible arrangement it's a numbered voice that is missing: "Stimme 2 in C".
						voice: match.own.length || match.shared.length ? undefined : wantedVoice(parts, choice, table),
						assigned: !!choice.assigned,
						// Without a part: whether the Besetzung has the instrument (#506). False: it doesn't play
						// here, nothing is missing; true: the part is missing; undefined: nobody can tell.
						scored: match.own.length || match.shared.length ? undefined : standIns.length > 0 || scoredFor(piece?.sheet?.instrumentation, choice.instrument, table),
						own: match.own.map(show),
						shared: match.shared.map(show),
						// Without a part of their own, those that can stand in (#548); the tag says for whom.
						standIns: standIns.map((part) => ({ ...show(part), notes: part.notes.filter((note) => !part.replaces || !note.startsWith('für ')) }))
					};
				})
			};
		});

	return {
		choices,
		label: formatInstruments(choices),
		// Each of their parts on its own ("Geige I", "Geige II"), to pick per concert or piece.
		sections,
		unknown: !choices.length && text ? text : null,
		// Paused and inactive members still get their parts, with a hint.
		status: member ? currentStatus(member, library.today) : 'aktiv',
		pausedUntil: member?.pausedUntil,
		instruments: playableInstruments(config),
		common: commonInstruments(config),
		concerts: [
			// A rehearsal asked for in the URL comes first, above the concerts.
			...(rehearsal
				? [
						{
							id: rehearsal.id,
							kind: 'probe' as 'probe' | 'konzert',
							title: rehearsal.title,
							label: rehearsal.label,
							jump: rehearsal.jump,
							day: rehearsal.day,
							month: rehearsal.month,
							days: rehearsal.days as number | undefined,
							note: rehearsal.note,
							lastNote: lastNoteFor(library, rehearsal.concertId, rehearsalNotes.byEvent, member),
							pieces: piecesOf(rehearsal.items, rehearsal.concert, playing(rehearsal.id, rehearsal.concertId), rehearsal.position),
							part: null
						}
					]
				: []),
			...concerts.map((concert) => ({
				id: concert.id,
				kind: 'konzert' as 'probe' | 'konzert',
				title: concert.title,
				label: concert.label?.long,
				// The switcher is narrow on a phone: "19. Nov." under the title (#223).
				jump: shortDateLabel(concert.dateKey, library.today, config.locale),
				day: concert.label?.day ?? '',
				month: concert.label?.month ?? '',
				days: concert.event?.daysUntil,
				note: undefined as string | undefined,
				lastNote: isPastConcert(concert, library.today) ? null : lastNoteFor(library, concert.id, rehearsalNotes.byEvent, member),
				pieces: piecesOf(programFor(concert, member), concert, playing(concert.id)),
				part: pickPart(concert)
			}))
		],
		// A concert picked in the switcher wins; else the rehearsal asked for, else the next concert.
		focus: (focus && focus.id === url.searchParams.get('konzert') ? focus.id : null) ?? rehearsal?.id ?? focus?.id ?? null,
		/** The concert that is over and only shown because nothing ahead has a programme yet. */
		last: last?.id ?? null,
		/** The pieces on the member's practice list (#603), by id; null for those without one. */
		practiceList,
		// Merging fetches the PDFs through the app, which is for signed-in members only.
		canMerge: locals.auth === 'on' && locals.access.member
	};
}

/** What a member's missing part (a placeholder) is for: the part to upload or wish for, "Flöte" and 1. */
export function gapFor(part: Pick<Part, 'status' | 'voices' | 'flex'>, choice: InstrumentChoice): WantedPart | undefined {
	const flexVoice = voiceName(config);
	if (part.status === 'missing' && part.flex && !part.voices.length && flexVoice) return { instrument: flexVoice, number: part.flex.numbers[0], key: flexKey(part.flex) };
	const voice = part.status === 'missing' ? part.voices.find((each) => each.instrument === choice.instrument) : undefined;
	return voice && { instrument: voice.instrument, number: voice.numbers.find((number) => !choice.numbers.length || choice.numbers.includes(number)) };
}
