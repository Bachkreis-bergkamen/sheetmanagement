import { accessFor } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { similarPieces, checkNewPiece } from '#lib/repertoire/archive-edit.ts';
import { checkConcert, refChanges, type ConcertValues } from '#lib/repertoire/concert-edit.ts';
import { concertKey } from '#lib/repertoire/concert-ref.ts';
import { fuzzyDateKey, parseFuzzyDate } from '#lib/repertoire/dates.ts';
import { splitList } from '#lib/repertoire/lists.ts';
import { orchestraChoices, rowOrchestra, sameOrchestra } from '#lib/repertoire/orchestras.ts';
import { writableValues, type PieceValues } from '#lib/repertoire/piece-edit.ts';
import { findConcertRow, normalize } from '#lib/repertoire/sheet.ts';
import { isPastTrip, tripFromForm, tripKeys, type NewTrip, type Trip, type TripKind } from '#lib/trips/trips.ts';
import { concertValues, followRefs } from '../archive.ts';
import { isOn } from '../env.ts';
import { getLibrary, isPastConcert, shownDates, type LibraryConcert } from '../library.ts';
import { today } from '../members.ts';
import { performersOf, performersOfRow } from '../program-page/view.ts';
import { appendRecords, readTab, refreshAfterWrite, updateRecords, withSheetLock } from '../sheet-writes.ts';
import { tripStore, tripViewer, visibleTrips } from '../trips.ts';
import { pieceNamed } from './piece-gaps.ts';

/**
 * The orchestra's past with an assistant (docs/wiki/MCP.md): every concert and trip in one short
 * list to compare with what the web knows, and many of them added or completed in one call. Only
 * what is over: a concert or trip ahead asks members to come, so people enter it themselves.
 */

export const MAX_SAVED = 20;
export const MAX_PROGRAMME = 60;

export interface ProgrammeEntry {
	piece: string;
	composer?: string;
	orchestra?: string;
	notes?: string;
	new?: boolean;
}
export interface ConcertEntry {
	id?: string;
	title?: string;
	date?: string;
	place?: string;
	orchestra?: string;
	programme?: ProgrammeEntry[];
	correct?: boolean;
	separate?: boolean;
}
export interface TripEntry {
	id?: string;
	title?: string;
	kind?: string;
	from?: string;
	to?: string;
	places?: string[];
	orchestra?: string;
	note?: string;
	correct?: boolean;
	separate?: boolean;
}

interface Skipped {
	entry: string;
	field?: string;
	reason: string;
	/** What may already be the same. */
	similar?: string[];
}
/** A value that was replaced, with what stood there: enough to put it back. */
interface Changed {
	entry: string;
	field: string;
	before: string;
	after: string;
}

const CORRECT = 'already filled; after the member agreed, send it again with correct: true';
const AHEAD = 'still ahead, members are asked to come: tell the member instead';

/** "2019" and "2019-10-12" may be the same day; two different days can't. */
const mayBeSameDay = (a: string, b: string) => !!a && !!b && (a.startsWith(b) || b.startsWith(a));

/** "a, EO" as the sheet writes it; undefined for an orchestra there isn't. */
function knownOrchestra(given: string): string | undefined {
	const wanted = rowOrchestra(given, config.orchestras);
	return orchestraChoices(config.orchestras).find((choice) => sameOrchestra(choice, wanted));
}

// ---------------------------------------------------------------- the list

export async function listHistory(locals: App.Locals) {
	const library = await getLibrary();
	const shown = await shownDates(library, locals);
	const trips = isOn('trips') ? await visibleTrips(locals) : [];
	return {
		today: library.today,
		orchestras: config.orchestras,
		concerts: library.concerts
			.filter((concert) => !concert.event || shown(concert.event))
			.map((concert) => ({
				id: concert.id,
				date: concert.dateKey || concert.dateText || '',
				title: concert.title,
				...(concert.location ? { place: concert.location } : {}),
				...(concert.orchestra ? { orchestra: concert.orchestra } : {}),
				...(concert.partners.length ? { guests: concert.partners.map((partner) => partner.name).join(', ') } : {}),
				...(concert.program.length ? { pieces: concert.program.length } : {}),
				...(isPastConcert(concert, library.today) ? {} : { ahead: true })
			})),
		trips: trips
			.map(({ trip }) => trip)
			.sort((a, b) => b.firstDay.localeCompare(a.firstDay))
			.map((trip) => ({
				id: trip.id,
				title: trip.title,
				kind: trip.kind,
				...tripKeys(trip),
				...(trip.stops.length ? { places: trip.stops.map((stop) => stop.place) } : {}),
				...(trip.orchestras.length ? { orchestra: trip.orchestras.join(', ') } : {}),
				...(trip.note ? { note: trip.note } : {}),
				...(isPastTrip(trip, library.today) ? {} : { ahead: true })
			}))
	};
}

// ---------------------------------------------------------------- concerts

type Fields = 'title' | 'date' | 'place' | 'orchestra';
const COLUMN = { title: 'title', date: 'date', place: 'location', orchestra: 'orchestra' } as const satisfies Record<Fields, keyof ConcertValues>;

/** The entry's values as the archive writes them; what can't be one is skipped. */
function givenValues(entry: ConcertEntry, name: string, skipped: Skipped[]): Partial<Record<Fields, string>> {
	const given: Partial<Record<Fields, string>> = {};
	if (entry.title) given.title = entry.title;
	if (entry.place) given.place = entry.place;
	if (entry.date) {
		const date = parseFuzzyDate(entry.date);
		if (date) given.date = fuzzyDateKey(date);
		else skipped.push({ entry: name, field: 'date', reason: 'write it as 1997-04-27, 1997-04 or 1997' });
	}
	if (entry.orchestra) {
		const orchestra = knownOrchestra(entry.orchestra);
		if (orchestra) given.orchestra = orchestra;
		else skipped.push({ entry: name, field: 'orchestra', reason: `one or more of: ${config.orchestras.join(', ')}` });
	}
	return given;
}

/** Adds and completes past concerts, their programmes too, in one turn at the sheet. */
export const saveConcerts = (locals: App.Locals, entries: ConcertEntry[]) =>
	withSheetLock(async () => {
		const skipped: Skipped[] = [];
		const changed: Changed[] = [];
		const library = await getLibrary();
		const table = await readTab('concerts');
		// The tab as it will be: entries are checked against each other, too.
		const next = { ...table, rows: table.rows.map((row) => ({ ...row, values: { ...row.values } })) };
		const updates = new Map<number, Partial<ConcertValues>>();
		const added: ConcertValues[] = [];
		/** The concerts whose programme follows, by name and day: ids may change with them. */
		const programmes: { key: string; id?: string; name: string; pieces: ProgrammeEntry[] }[] = [];
		let filled = 0;

		for (const entry of entries) {
			const name = entry.id ?? [entry.title, entry.date].filter(Boolean).join(', ');
			const given = givenValues(entry, name, skipped);

			if (!entry.id) {
				if (!given.title || !given.date) {
					skipped.push({ entry: name, reason: 'a new concert needs a title and a date' });
					continue;
				}
				if (given.date >= library.today.slice(0, given.date.length)) {
					skipped.push({ entry: name, reason: AHEAD });
					continue;
				}
				if (!accessFor(locals.access, given.orchestra).rights.has('archiv.bearbeiten')) {
					skipped.push({ entry: name, reason: 'the member may not edit this orchestra’s archive' });
					continue;
				}
				const date = given.date;
				const similar = [
					...library.concerts.filter((concert) => mayBeSameDay(concert.dateKey, date)).map((concert) => `${concert.id}: ${concert.title}, ${concert.dateKey}`),
					...added.filter((concert) => mayBeSameDay(concert.date, date)).map((concert) => `${concert.title}, ${concert.date}`)
				];
				if (similar.length && !entry.separate) {
					skipped.push({ entry: name, reason: 'may be there already; use its id, or separate: true for another concert', similar: similar.slice(0, 8) });
					continue;
				}
				const checked = checkConcert({ title: given.title, date, location: given.place ?? '', orchestra: given.orchestra ?? '' }, next);
				if ('problem' in checked) {
					skipped.push({ entry: name, reason: t.archive.problems[checked.problem] });
					continue;
				}
				added.push(checked.values);
				next.rows.push({ row: -added.length, values: checked.values as (typeof next.rows)[number]['values'] });
				if (entry.programme?.length) programmes.push({ key: concertKey(checked.values.title, date), name, pieces: entry.programme });
				continue;
			}

			const concert = library.concertsById.get(entry.id);
			// Found as it was read; a row an earlier entry changed goes by the same number.
			const at = concert?.sheet && findConcertRow(table, concert.sheet)?.row;
			const row = next.rows.find((one) => one.row === at);
			const refusal = !concert
				? 'no such concert'
				: !isPastConcert(concert, library.today)
					? AHEAD
					: !row
						? 'only in the calendar, not in the archive’s table: tell the member'
						: !accessFor(locals.access, concert.orchestra).rights.has('archiv.bearbeiten')
							? 'the member may not edit this orchestra’s archive'
							: undefined;
			if (!concert || !row || refusal) {
				skipped.push({ entry: name, reason: refusal! });
				continue;
			}
			// What the calendar says shows before the archive's row, so writing the row wouldn't help.
			const { event } = concert;
			const shown: Record<Fields, string> = { title: concert.title, date: concert.dateKey || (concert.dateText ?? ''), place: concert.location ?? '', orchestra: concert.orchestra ?? '' };
			const fromCalendar: Record<Fields, boolean> = { title: !!event, date: !!event, place: !!event?.location, orchestra: false };
			const values: Partial<ConcertValues> = {};
			const replaced: Changed[] = [];
			for (const field of Object.keys(given) as Fields[]) {
				const after = given[field]!;
				const before = shown[field];
				if (after === before || (!entry.correct && normalize(after) === normalize(before))) continue;
				// "2019" → "2019-10-12" says the same more exactly.
				const free = !before || (field === 'date' && !!concert.dateKey && after.startsWith(before));
				if (fromCalendar[field]) skipped.push({ entry: name, field, reason: `the calendar says "${before}"; it is changed on the concert’s page` });
				else if (!free && !entry.correct) skipped.push({ entry: name, field, reason: CORRECT });
				else {
					values[COLUMN[field]] = after;
					if (before) replaced.push({ entry: name, field, before, after });
				}
			}
			if (values.date && values.date >= library.today.slice(0, values.date.length)) {
				skipped.push({ entry: name, field: 'date', reason: AHEAD });
				continue;
			}
			if (Object.keys(values).length) {
				const checked = checkConcert({ ...concertValues(row), ...values }, next, row.row);
				if ('problem' in checked) {
					skipped.push({ entry: name, reason: t.archive.problems[checked.problem] });
					continue;
				}
				Object.assign(row.values, values);
				updates.set(row.row, { ...updates.get(row.row), ...values });
				changed.push(...replaced);
				filled += Object.keys(values).length - replaced.length;
			}
			if (entry.programme?.length) programmes.push({ key: concertKey(row.values.title, row.values.date), id: concert.event ? concert.id : undefined, name, pieces: entry.programme });
		}

		if (added.length || updates.size) {
			// Rows that name a concert whose name or day changed, or whose name isn't its own any more, follow.
			await followRefs(refChanges(table, next.rows.map((row) => ({ row: row.row, values: concertValues(row) }))));
			// Read again: following may have changed "Programm wie" in this tab.
			const fresh = await readTab('concerts');
			await updateRecords('concerts', fresh, [...updates].map(([row, values]) => ({ row, values })));
			await appendRecords('concerts', fresh, added);
			await refreshAfterWrite();
		}
		const played = programmes.length ? await addProgrammes(locals, programmes, skipped) : undefined;

		const now = await getLibrary();
		const idOf = ({ title, date }: ConcertValues) => now.concerts.find((concert) => concert.sheet && concertKey(concert.sheet.title, concert.sheet.date) === concertKey(title, date))?.id;
		return {
			added: added.map((concert) => ({ id: idOf(concert), title: concert.title, date: concert.date })),
			filled,
			...(changed.length ? { changed } : {}),
			...(played?.pieces ? { programmePieces: played.pieces } : {}),
			...(played?.created.length ? { newPieces: played.created } : {}),
			...(skipped.length ? { skipped } : {})
		};
	});

/** Puts pieces at the end of each programme; those already in it stay as they are. */
async function addProgrammes(locals: App.Locals, wanted: { key: string; id?: string; name: string; pieces: ProgrammeEntry[] }[], skipped: Skipped[]) {
	const library = await getLibrary();
	const pieces = library.pieces.filter((piece) => piece.sheet?.title);
	const pieceTable = await readTab('pieces');
	const created: PieceValues[] = [];

	/** The name a programme row uses for the piece: one in the archive, or a new one without sheet music. */
	const nameOf = (entry: ProgrammeEntry, concert: string): string | undefined => {
		const found = pieceNamed(pieces, entry.piece);
		if (typeof found !== 'string') return found.sheet!.title;
		const isNew = created.find((piece) => normalize(piece.title) === normalize(entry.piece));
		if (isNew) return isNew.title;
		if (pieces.some((piece) => normalize(piece.title) === normalize(entry.piece))) {
			skipped.push({ entry: concert, field: entry.piece, reason: found });
			return undefined;
		}
		const similar = entry.new ? [] : similarPieces({ title: entry.piece, composer: entry.composer }, pieces);
		if (similar.length) {
			skipped.push({ entry: concert, field: entry.piece, reason: 'may be one of these; use its title, or new: true for another piece', similar: similar.map((piece) => piece.sheet!.title) });
			return undefined;
		}
		const checked = checkNewPiece({ title: entry.piece, composer: entry.composer ?? '' }, pieceTable);
		if ('problem' in checked) {
			skipped.push({ entry: concert, field: entry.piece, reason: t.pieceEditor.problems[checked.problem] });
			return undefined;
		}
		created.push(checked.values);
		return checked.values.title;
	};

	const rows: Record<'concert' | 'position' | 'piece' | 'notes' | 'orchestra', string>[] = [];
	for (const { key, id, name, pieces: entries } of wanted) {
		const concert: LibraryConcert | undefined = id ? library.concertsById.get(id) : library.concerts.find((one) => !one.event && one.sheet && concertKey(one.sheet.title, one.sheet.date ?? one.sheet.dateText) === key);
		const refusal = !concert?.sheet
			? 'its programme could not be saved, try again'
			: concert.sharedFrom || concert.sheet.sameProgramAs
				? `plays the programme of "${concert.sharedFrom?.title ?? concert.sheet.sameProgramAs}"`
				: !accessFor(locals.access, concert.orchestra).rights.has('programme.bearbeiten')
					? 'the member may not edit this programme'
					: undefined;
		if (!concert?.sheet || refusal) {
			skipped.push({ entry: name, field: 'programme', reason: refusal! });
			continue;
		}
		const known = [...config.orchestras, ...concert.partners.map((partner) => partner.shortName)];
		const there = new Set(concert.sheet.program.map((entry) => normalize(entry.pieceName)));
		let position = Math.max(0, ...concert.sheet.program.map((entry) => entry.position ?? 0));
		for (const entry of entries) {
			if (entry.orchestra && splitList(entry.orchestra).some((one) => !known.some((orchestra) => sameOrchestra(orchestra, one)))) {
				skipped.push({ entry: name, field: entry.piece, reason: `orchestra: one or more of ${known.join(', ')}` });
				continue;
			}
			const piece = nameOf(entry, name);
			if (!piece || there.has(normalize(piece))) continue;
			there.add(normalize(piece));
			rows.push({
				concert: concert.sheet.ref,
				position: String(++position),
				piece,
				notes: entry.notes ?? '',
				orchestra: performersOf(concert).length ? (performersOfRow(concert, entry.orchestra) ?? '') : ''
			});
		}
	}
	// The pieces first: a programme row has to name one that is there.
	if (created.length) {
		await appendRecords('pieces', pieceTable, created.map((piece) => writableValues(piece, pieceTable)));
	}
	if (rows.length) await appendRecords('program', await readTab('program'), rows.map(({ orchestra, ...row }) => ({ ...row, ...(orchestra ? { orchestra } : {}) })));
	if (created.length || rows.length) await refreshAfterWrite();
	return { pieces: rows.length, created: created.map((piece) => piece.title) };
}

// ---------------------------------------------------------------- trips

/** The trip as its form would send it, so that it passes the same checks. */
function checkTrip(trip: Pick<NewTrip, 'title' | 'kind' | 'stops' | 'orchestras' | 'note'> & { from: string; to: string }) {
	const form = new FormData();
	for (const [field, value] of Object.entries({ title: trip.title, kind: trip.kind, firstDay: trip.from, lastDay: trip.to, note: trip.note ?? '' })) form.set(field, value);
	for (const orchestra of trip.orchestras) form.append('orchestra', orchestra);
	for (const stop of trip.stops) {
		form.append('stopPlace', stop.place);
		form.append('stopFrom', stop.from);
		form.append('stopUntil', stop.until);
	}
	return tripFromForm(form, { orchestras: config.orchestras, today: today() });
}

const daysText = ({ from, to }: { from: string; to: string }) => (from === to ? from : `${from} – ${to}`);

/** Adds and completes past trips. */
export const saveTrips = (locals: App.Locals, entries: TripEntry[]) =>
	withSheetLock(async () => {
		const store = tripStore();
		const viewer = await tripViewer(locals);
		if (!store || !viewer) return { problem: t.trips.notSetUp };
		const day = today();
		const trips = await store.list();
		const skipped: Skipped[] = [];
		const changed: Changed[] = [];
		const added: { id: string; title: string }[] = [];
		let filled = 0;

		for (const entry of entries) {
			const name = entry.id ?? entry.title ?? '';
			const skip = (reason: string, more: Partial<Skipped> = {}) => void skipped.push({ entry: name, reason, ...more });
			const orchestra = entry.orchestra ? knownOrchestra(entry.orchestra) : undefined;
			if (entry.orchestra && !orchestra) skip(`one or more of: ${config.orchestras.join(', ')}`, { field: 'orchestra' });

			if (!entry.id) {
				const { title = '', kind = 'konzertfahrt', from = '', to = from, places = [] } = entry;
				const checked = checkTrip({
					title,
					kind: kind as TripKind,
					from,
					to,
					stops: places.map((place) => ({ place, from: '', until: '' })),
					orchestras: splitList(orchestra),
					note: entry.note
				});
				if ('problem' in checked) {
					skip(t.trips.problems[checked.problem]);
					continue;
				}
				if (!isPastTrip(checked.trip, day)) {
					skip(AHEAD);
					continue;
				}
				const similar = trips.filter((trip) => trip.firstDay <= checked.trip.lastDay && checked.trip.firstDay <= trip.lastDay);
				if (similar.length && !entry.separate) {
					skip('may be there already; use its id, or separate: true for another trip', { similar: similar.map((trip) => `${trip.id}: ${trip.title}, ${daysText(tripKeys(trip))}`) });
					continue;
				}
				// Nobody signs up any more, so nobody is asked for lists either.
				const trip = await store.create({ ...checked.trip, lists: [], questions: [] }, viewer.email);
				trips.push(trip);
				added.push({ id: trip.id, title: trip.title });
				continue;
			}

			const index = trips.findIndex((trip) => trip.id === entry.id);
			const trip: Trip | undefined = trips[index];
			if (!trip || !isPastTrip(trip, day)) {
				skip(trip ? AHEAD : 'no such trip');
				continue;
			}
			const known = tripKeys(trip);
			const from = entry.from ?? known.from;
			// "1997-10" for a trip of "1997" is all of it; a new first day alone leaves the last one.
			const days = { from, to: entry.to ?? (from.length === known.to.length ? known.to : from) };
			// "2001" → "2001-10-03" says the same more exactly.
			const exacter = days.from.length > known.from.length && days.from.startsWith(known.from) && days.to.startsWith(known.to);
			const places = entry.places ?? trip.stops.map((stop) => stop.place);
			const next = { title: entry.title ?? trip.title, kind: (entry.kind ?? trip.kind) as TripKind, orchestras: splitList(orchestra ?? trip.orchestras.join(', ')), note: entry.note ?? trip.note };
			const differences = (
				[
					['title', trip.title, next.title],
					['kind', trip.kind, next.kind],
					['days', daysText(known), daysText(days)],
					['places', trip.stops.map((stop) => stop.place).join('; '), places.join('; ')],
					['orchestra', trip.orchestras.join(', '), next.orchestras.join(', ')],
					['note', trip.note ?? '', next.note ?? '']
				] as const
			).filter(([, before, after]) => before.trim() !== after.trim());
			if (!differences.length) continue;
			const refused = differences.filter(([field, before]) => before && !entry.correct && !(field === 'days' && exacter)).map(([field]) => field);
			for (const field of refused) skip(CORRECT, { field });
			const may = (field: (typeof differences)[number][0]) => !refused.includes(field);
			// A stop that lasted the whole trip still does; a place that stays keeps its days.
			const stops = (may('places') ? places : trip.stops.map((stop) => stop.place)).map((place) => {
				const stop = trip.stops.find((one) => normalize(one.place) === normalize(place));
				return { place, from: !stop || stop.from === trip.firstDay ? '' : stop.from, until: !stop || stop.until === trip.lastDay ? '' : stop.until };
			});
			const checked = checkTrip({
				title: may('title') ? next.title : trip.title,
				kind: may('kind') ? next.kind : trip.kind,
				...(may('days') ? days : known),
				stops,
				orchestras: may('orchestra') ? next.orchestras : trip.orchestras,
				note: may('note') ? next.note : trip.note
			});
			if ('problem' in checked) {
				skip(t.trips.problems[checked.problem]);
				continue;
			}
			if (!isPastTrip(checked.trip, day)) {
				skip(AHEAD, { field: 'days' });
				continue;
			}
			const saved = differences.filter(([field]) => may(field));
			if (!saved.length) continue;
			// What the form's other fields hold stays as it is.
			const { organisers, lists, questions, pictureSearch, noPicture, cover, signupUntil, cap } = trip;
			const kept = { organisers, lists, questions, ...(pictureSearch ? { pictureSearch } : {}), ...(noPicture ? { noPicture } : {}), ...(cover ? { cover } : {}), ...(signupUntil ? { signupUntil } : {}), ...(cap ? { cap } : {}) };
			await store.update(trip.id, { ...checked.trip, ...kept });
			trips[index] = { ...trip, known: undefined, ...checked.trip, ...kept };
			for (const [field, before, after] of saved) {
				if (before) changed.push({ entry: name, field, before, after });
				else filled++;
			}
		}
		return { added, filled, ...(changed.length ? { changed } : {}), ...(skipped.length ? { skipped } : {}) };
	});
