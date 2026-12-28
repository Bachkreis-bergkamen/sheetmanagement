import { watchUrl, type AlbumComment, type AlbumPhoto, type AlbumVideo } from '#lib/album/album.ts';
import { normalizeEmail } from '#lib/access/access.ts';
import { parseVotes, submitterEmail } from '#lib/feedback/feedback.ts';
import * as t from '#lib/i18n/texts.ts';
import { LAYOUT, normalize, type Table, type TabKey } from '#lib/repertoire/sheet.ts';
import type { Poll, PollResponse } from '#lib/polls/polls.ts';
import { instrumentName, type InstrumentLoan, type LendInstrument } from '#lib/lending/lending.ts';
import type { DutySlot, DutyTake, Ride } from '#lib/duties/duties.ts';
import { tripKeys, type Participant, type Trip } from '#lib/trips/trips.ts';
import type { Instrument, KeptList, ListEntry } from '#lib/trips/lists.ts';
import type { Arrangement } from '#lib/trips/organising.ts';
import type { Offer } from '#lib/offers/offers.ts';
import type { Take } from '#lib/practice/takes.ts';
import type { KummerMessage, KummerThread } from '#lib/kummer/kummer.ts';
import type { PageMarks, PracticeDay, PushDevice, SentReminder, TourOutcome } from '#lib/server/db/types.ts';

/**
 * "Meine Daten herunterladen" (#158): everything the sheet keeps about one member, row by
 * row, with the sheet's own column names, so a request for access (Art. 15 GDPR) is answered
 * from the profile. Other people's data in the same rows stays out: of a wish, only whether
 * the member gave it a +1, not who else did, nor who made it if that was someone else.
 */

/** The tabs that hold rows about people, and how a row is recognised as the member's. */
type Owner = (values: Record<string, string>, who: { email: string; name: string }) => boolean;
const byEmail =
	(column: string): Owner =>
	(values, who) =>
		normalizeEmail(values[column] ?? '') === who.email;
const byName =
	(column: string): Owner =>
	(values, who) =>
		!!who.name && normalize(values[column] ?? '') === normalize(who.name);

const OWNERS: Partial<Record<TabKey, Owner>> = {
	members: byEmail('email'),
	requests: byEmail('email'),
	signups: byEmail('who'),
	attendance: byEmail('who'),
	// Theirs because they reported it, or because they're to scan it.
	reports: (values, who) => submitterEmail(values.reportedBy ?? '') === who.email || byEmail('assignee')(values, who),
	wishes: (values, who) => submitterEmail(values.submittedBy ?? '') === who.email || parseVotes(values.votes ?? '').includes(who.email),
	pieceNotes: byName('by'),
	missingParts: byEmail('assignee'),
	partAssignments: (values, who) => byEmail('who')(values, who) || byName('by')(values, who),
	rehearsalNotes: byName('by')
};

/**
 * Columns that name a person, and whether that's the member. Anyone else named there stays out:
 * who made a wish they gave a +1, who reported a part they scan, whom they gave a part to.
 */
const NAMES: Partial<Record<TabKey, Record<string, (value: string, who: { email: string; name: string }) => boolean>>> = {
	wishes: { submittedBy: (value, who) => submitterEmail(value) === who.email },
	reports: {
		reportedBy: (value, who) => submitterEmail(value) === who.email,
		assignee: (value, who) => normalizeEmail(value) === who.email
	},
	partAssignments: {
		// An instrument ("Saxophon") names nobody.
		who: (value, who) => !value.includes('@') || normalizeEmail(value) === who.email,
		by: (value, who) => !!who.name && normalize(value) === normalize(who.name)
	}
};

export type MyData = Record<string, Record<string, string>[]>;

/**
 * The member's rows per tab, by the tab's name; tabs without any are left out. `tables` are
 * the tabs as read; a missing tab has nothing to give.
 */
export function myData(who: { email: string; name: string }, tables: Partial<Record<TabKey, Table<string>>>): MyData {
	const me = { email: normalizeEmail(who.email), name: who.name.trim() };
	const data: MyData = {};
	for (const [key, owns] of Object.entries(OWNERS) as [TabKey, Owner][]) {
		const table = tables[key];
		if (!table) continue;
		const columns = LAYOUT[key].columns as Record<string, string>;
		const rows = table.rows
			.filter((row) => owns(row.values, me))
			.map((row) => {
				const out: Record<string, string> = {};
				for (const [column, value] of Object.entries(row.values)) {
					if (key === 'wishes' && column === 'votes') continue;
					const isMe = NAMES[key]?.[column];
					if (isMe && !isMe(value, me)) continue;
					if (value && columns[column]) out[columns[column]] = value;
				}
				// Who else gave a +1 is theirs; only the member's own +1 belongs here.
				if (key === 'wishes') out[t.myData.myVote] = parseVotes(row.values.votes ?? '').includes(me.email) ? t.myData.yes : t.myData.no;
				return out;
			});
		if (rows.length) data[LAYOUT[key].tab] = rows;
	}
	return data;
}

/**
 * What the app keeps about the member in D1 (#161): their devices for notifications and the
 * reminders they got. A device's keys only encrypt messages to it; they're named, not given.
 */
export function storedData(
	devices: Pick<PushDevice, 'endpoint' | 'createdAt'>[],
	reminders: SentReminder[],
	mailOff = false,
	tour: TourOutcome | null = null,
	practice: { on: boolean; days: PracticeDay[] } = { on: false, days: [] },
	marks: PageMarks[] = []
): MyData {
	const data: MyData = {};
	if (devices.length) {
		data[t.myData.devices] = devices.map((device) => ({
			[t.myData.pushService]: new URL(device.endpoint).host,
			[t.myData.since]: device.createdAt ?? '',
			[t.myData.keys]: t.myData.keysStored
		}));
	}
	if (reminders.length) {
		data[t.myData.reminders] = reminders.map((reminder) => ({
			[t.myData.reminderKind]: t.myData.reminderKinds[reminder.kind] ?? reminder.kind,
			// Loans are "piece|return date".
			[t.myData.reminderAbout]: reminder.subject.replaceAll('|', ', '),
			[t.myData.sentAt]: reminder.sentAt
		}));
	}
	// Turned off on /profil (#123); "on" is the default and nothing is stored for it.
	if (mailOff) data[t.myData.mailReminders] = [{ [t.myData.mailState]: t.myData.mailOff }];
	// So the tour isn't offered again; nothing is stored before it's finished or skipped.
	if (tour) data[t.myData.tour] = [{ [t.myData.mailState]: tour === 'done' ? t.myData.tourDone : t.myData.tourSkipped }];
	// Practice time: off unless the member turned it on, and nothing is stored before.
	if (practice.on || practice.days.length) {
		data[t.practice.data] = [
			{ [t.practice.dataOn]: practice.on ? t.myData.yes : t.myData.no },
			...practice.days.map((day) => ({ [t.practice.dataDay]: day.day, [t.practice.dataMinutes]: String(Math.round(day.seconds / 60)) }))
		];
	}
	// Pen marks in the practice viewer, per page, with the strokes themselves.
	if (marks.length) {
		data[t.practice.dataMarks] = marks.map((page) => ({
			[t.practice.dataFile]: page.file,
			[t.practice.dataPage]: String(page.page),
			[t.practice.dataStrokes]: JSON.stringify(page.strokes)
		}));
	}
	return data;
}

/** The practice list (#603), a row per piece. */
export const practiceListData = (titles: string[]): MyData => (titles.length ? { [t.practiceList.data]: titles.map((title) => ({ [t.practiceList.dataPiece]: title })) } : {});

/** "Bitte proben" (#615), a row per piece. */
export const rehearsalAskData = (asks: { concert: string; piece: string; passage: string; askedAt: string }[]): MyData =>
	asks.length
		? { [t.rehearsalAsks.data]: asks.map((ask) => ({ [t.rehearsalAsks.dataConcert]: ask.concert, [t.rehearsalAsks.dataPiece]: ask.piece, [t.rehearsalAsks.dataPassage]: ask.passage, [t.rehearsalAsks.dataAt]: ask.askedAt })) }
		: {};

/** Parts they uploaded for the archive, and what became of them. */
export const offerData = (offers: Pick<Offer, 'pieceName' | 'part' | 'comment' | 'status' | 'note' | 'createdAt'>[]): MyData =>
	offers.length
		? { [t.offers.data]: offers.map((offer) => ({ [t.offers.dataPiece]: offer.pieceName, [t.offers.dataPart]: offer.part, [t.offers.dataComment]: offer.comment, [t.offers.dataStatus]: t.offers.status[offer.status], [t.offers.dataNote]: offer.note, [t.offers.dataAt]: offer.createdAt })) }
		: {};

/** The member's practice recordings (#666); the sound itself plays in the app. */
export const takeData = (takes: Pick<Take, 'label' | 'file' | 'seconds' | 'createdAt'>[]): MyData =>
	takes.length ? { [t.takes.data]: takes.map((take) => ({ [t.takes.dataLabel]: take.label, [t.takes.dataFile]: take.file, [t.takes.dataSeconds]: String(take.seconds), [t.takes.dataAt]: take.createdAt })) } : {};

/** The member's side of the buddies (#667): that they help and since when, not who the other one is. */
export const buddyData = ({ offers, pairs }: { offers: boolean; pairs: { as: 'newcomer' | 'buddy'; since: string }[] }): MyData =>
	offers || pairs.length
		? {
				[t.buddies.data]: [
					...(offers ? [{ [t.buddies.dataOffer]: t.signups.answerValues.yes }] : []),
					...pairs.map((pair) => ({ [t.buddies.dataAs]: pair.as === 'newcomer' ? t.buddies.dataNew : t.buddies.dataBuddy, [t.buddies.dataSince]: pair.since }))
				]
			}
		: {};

/** The member's answers in date polls (#95), one row per date they answered. */
export function pollData(answers: { poll: Poll; response: PollResponse }[]): MyData {
	const rows = answers.flatMap(({ poll, response }) =>
		poll.options
			.filter((option) => response.choices[option.id])
			.map((option) => ({
				[t.myData.poll]: poll.title,
				[t.myData.pollDate]: [option.until ? `${option.date}–${option.until}` : option.date, option.start && `${option.start}${option.end ? `–${option.end}` : ''}`].filter(Boolean).join(' '),
				[t.myData.pollAnswer]: t.polls.answer[response.choices[option.id]],
				[t.myData.pollComment]: response.comment ?? '',
				[t.myData.pollAnsweredAt]: response.updatedAt
			}))
	);
	return rows.length ? { [t.myData.polls]: rows } : {};
}

/** The orchestra's instruments lent to the member (#296): which one, when, and its state then. */
export function lendingData(entries: { loan: InstrumentLoan; instrument: LendInstrument }[]): MyData {
	const e = t.lending.exported;
	const rows = entries.map(({ loan, instrument }) => ({
		[e.instrument]: [instrumentName(instrument), instrument.maker, instrument.serial].filter(Boolean).join(', '),
		[e.from]: loan.from,
		[e.due]: loan.due ?? '',
		[e.returned]: loan.returned ?? '',
		[e.handover]: loan.handover ?? '',
		[e.confirmed]: loan.confirmed ?? '',
		[e.returnNote]: loan.returnNote ?? '',
		...(loan.wish ? { [e.wish]: loan.wish.due, [e.wishNote]: loan.wish.note ?? '' } : {}),
		...(loan.declined ? { [e.declined]: loan.declined.due, [e.declineNote]: loan.declined.note ?? '' } : {})
	}));
	return rows.length ? { [t.lending.title]: rows } : {};
}

/** The duties the member took for dates (#298), and the lifts they offered or asked for (#196). */
export function dutyData(entries: { take: DutyTake; slot: DutySlot }[], rides: Ride[] = []): MyData {
	const e = t.duties.exported;
	const rows = entries.map(({ slot }) => ({
		[e.event]: slot.eventTitle,
		[e.day]: slot.eventDay,
		[e.task]: slot.task,
		[e.time]: slot.from ? [slot.from, slot.to].filter(Boolean).join('–') : ''
	}));
	const lifts = rides.map((ride) => ({
		[e.event]: ride.eventTitle,
		[e.day]: ride.eventDay,
		[e.kind]: ride.kind === 'offer' ? t.duties.offers : t.duties.requests,
		[e.from]: ride.from,
		[e.seats]: String(ride.seats),
		[e.note]: ride.note ?? ''
	}));
	return { ...(rows.length ? { [t.duties.title]: rows } : {}), ...(lifts.length ? { [t.duties.rides]: lifts } : {}) };
}

/** The photos the member uploaded and what they wrote in the album (#66); the images stay in the album. */
export function albumData(photos: AlbumPhoto[], comments: AlbumComment[], titles: Map<string, string>, videos: AlbumVideo[] = []): MyData {
	const e = t.album.exported;
	const uploads = photos.map((photo) => ({
		[e.album]: photo.title,
		[e.caption]: photo.caption ?? '',
		[e.status]: e.statuses[photo.status],
		[e.uploaded]: photo.createdAt.slice(0, 10)
	}));
	const said = comments.map((comment) => ({ [e.album]: titles.get(comment.album) ?? comment.album, [e.text]: comment.text, [e.written]: comment.createdAt.slice(0, 10) }));
	const films = videos.map((video) => ({ [e.album]: video.albumTitle, [e.text]: video.title, [e.link]: watchUrl(video.youtube, video.start), [e.status]: e.statuses[video.status], [e.uploaded]: video.createdAt.slice(0, 10) }));
	return { ...(uploads.length ? { [e.photos]: uploads } : {}), ...(films.length ? { [e.videos]: films } : {}), ...(said.length ? { [e.comments]: said } : {}) };
}

/** The member's sign-ups for trips (#334): which trip, as what, and what they told the organisers. */
export function tripData(entries: { trip: Trip; participant: Participant }[]): MyData {
	const rows = entries.map(({ trip, participant }) => ({
		[t.myData.trip]: trip.title,
		[t.myData.tripDays]: [...new Set(Object.values(tripKeys(trip)))].join('–'),
		[t.myData.tripRole]: participant.roles.map((role) => t.trips.roles[role]).join(', '),
		[t.myData.tripStatus]: t.myData.tripStatuses[participant.status],
		[t.myData.tripArrival]: participant.arrival ?? '',
		[t.myData.tripDeparture]: participant.departure ?? '',
		[t.myData.tripNote]: participant.note ?? '',
		[t.myData.tripSignedUpAt]: participant.signedUpAt
	}));
	return rows.length ? { [t.myData.trips]: rows } : {};
}

/**
 * The member's trip lists (#334, step 2): what they filled in for each trip, what they keep for
 * the next one, and their instruments. As stored, with the trip's name added.
 */
export function tripListData(
	lists: ListEntry[],
	kept: KeptList[],
	instruments: Instrument[],
	trips: Pick<Trip, 'id' | 'title' | 'rooms' | 'vehicles'>[],
	arrangements: Arrangement[] = []
): MyData {
	const title = new Map(trips.map((trip) => [trip.id, trip.title]));
	const f = t.trips.lists.instruments;
	const o = t.trips.organising;
	// Where they slept and rode, what they paid and packed (step 3): by name, as the trip calls them.
	const arranged = arrangements.map((one) => {
		const trip = trips.find((other) => other.id === one.tripId);
		const vehicle = (id?: string) => trip?.vehicles?.find((other) => other.id === id)?.name ?? id ?? '';
		return {
			[t.myData.trip]: title.get(one.tripId) ?? one.tripId,
			[o.stays.title]: trip?.rooms?.find((room) => room.id === one.room)?.name ?? one.room ?? '',
			[o.transport.legs.hin]: vehicle(one.rides?.hin),
			[o.transport.legs.rueck]: vehicle(one.rides?.rueck),
			[o.costs.fee]: one.fee === undefined ? '' : String(one.fee / 100),
			[o.costs.paidOn]: one.paidOn ?? '',
			[o.packing.title]: String(one.packed?.length ?? 0)
		};
	});
	return {
		...(arranged.length ? { [t.myData.tripArranged]: arranged } : {}),
		...(lists.length
			? { [t.myData.tripLists]: lists.map((entry) => ({ [t.myData.trip]: title.get(entry.tripId) ?? entry.tripId, [t.myData.tripList]: t.trips.lists.kinds[entry.kind], [t.myData.tripAnswers]: JSON.stringify(entry.data), [t.myData.tripSavedAt]: entry.savedAt })) }
			: {}),
		...(kept.length ? { [t.myData.tripKept]: kept.map((list) => ({ [t.myData.tripList]: t.trips.lists.kinds[list.kind], [t.myData.tripAnswers]: JSON.stringify(list.data), [t.myData.tripSavedAt]: list.savedAt })) } : {}),
		...(instruments.length
			? {
					[t.myData.tripInstruments]: instruments.map((instrument) => ({
						[f.name]: instrument.name,
						[f.owner]: f.owners[instrument.owner],
						[f.value]: instrument.value === undefined ? '' : String(instrument.value),
						[f.insurance]: f.insurances[instrument.insurance],
						[f.serial]: instrument.serial ?? '',
						[f.bulky]: instrument.bulky ? t.trips.lists.yes : t.trips.lists.no,
						[f.confirmedAt]: instrument.confirmedAt ?? ''
					}))
				}
			: {})
	};
}

/**
 * The Kummerkasten: what the member wrote, with the answers they got, and what they answered as
 * Leitung. Of those answers only their own text: whose thread it was is that person's.
 */
export function kummerData(threads: { thread: KummerThread; messages: KummerMessage[] }[], answers: Pick<KummerMessage, 'body' | 'createdAt'>[]): MyData {
	const e = t.kummer.exported;
	const written = threads.flatMap(({ thread, messages }) =>
		messages.map((message) => ({
			[t.kummer.subject]: thread.subject,
			[e.from]: message.fromAuthor ? t.kummer.you : (message.senderName ?? ''),
			[t.kummer.body]: message.body,
			[e.at]: message.createdAt
		}))
	);
	const answered = answers.map((message) => ({ [t.kummer.body]: message.body, [e.at]: message.createdAt }));
	return { ...(written.length ? { [t.kummer.title]: written } : {}), ...(answered.length ? { [e.answers]: answered } : {}) };
}

/** A file name without characters that trouble file systems: "meine-daten-mia-example-org.json". */
export function exportFileName(email: string): string {
	return `${t.myData.fileName}-${normalizeEmail(email).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.json`;
}
