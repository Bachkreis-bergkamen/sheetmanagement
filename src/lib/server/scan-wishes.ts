import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { isActiveReport, isScanWish, scanWishHref, submitterEmail, type Report } from '#lib/feedback/feedback.ts';
import * as t from '#lib/i18n/texts.ts';
import { flexKeysOf } from '#lib/music/flex-form.ts';
import { flexKey, flexKeys } from '#lib/music/flex-rows.ts';
import { commonInstruments, formatInstrument, parseInstruments, PART_NUMBERS, playableInstruments, voiceName, type InstrumentChoice } from '#lib/music/my-parts.ts';
import type { Part } from '#lib/music/types.ts';
import { shortDateLabel } from '#lib/repertoire/dates.ts';
import { isGap } from '#lib/repertoire/missing-parts.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { addScanWish, feedbackUser, formText } from './feedback.ts';
import { getLibrary, isPastConcert, type Library, type LibraryPiece } from './library.ts';
import { notSaved } from './not-saved.ts';
import { offersOn, ownOffers, waitingOffers } from './offers.ts';
import { takesParts } from './piece-folder.ts';
import { getAccessList, getFeedback, getMusicConfig } from './repertoire.ts';
import { SheetLayoutError } from './sheet-writes.ts';

/**
 * Scan wishes (/scan-wunsch): a member asks for a part or a whole piece the archive lacks. A wish
 * is a report that starts in "Zum Scannen", so it's on the scanning team's board (/meldungen) at
 * once, and the member hears when it's scanned. Who has the part themselves uploads it here
 * instead (offers.ts).
 */

/** The files that are there and in order, but for recordings. A gap (FEHLT, LEER …) can still be wished for. */
const partsThere = (piece: LibraryPiece) => (piece.detail?.parts ?? []).filter((part) => part.status === 'ok' && part.kind !== 'audio');

/** The numbered voices of a flexible arrangement ("Stimme 1 bis 5") and the keys they can be wished for in; null for any other piece. */
function flexOf(piece: LibraryPiece) {
	const parts = (piece.detail?.parts ?? []).filter((part) => part.flex);
	const instrument = voiceName(config);
	if (!parts.length || !instrument) return null;
	const last = Math.max(FLEX_VOICES, ...parts.flatMap((part) => part.flex!.numbers));
	return { instrument, numbers: Array.from({ length: last }, (_, i) => i + 1), keys: [...new Set([...flexKeysOf(config), ...flexKeys(parts)])] };
}

/** How many voices a flexible arrangement usually has; one with more offers those too. */
const FLEX_VOICES = 5;

/** Whether a file is this instrument's own part: "Klarinette I & II in B" for Klarinette II, but not one that only stands in for another. */
const isPartFor = (part: Part, instrument: string, number: number | undefined) =>
	!part.replaces?.length &&
	(part.voices.length
		? part.voices.some((voice) => voice.instrument === instrument && (number ? voice.numbers.includes(number) : !voice.numbers.length))
		: !number && part.instruments.includes(instrument));

/** A piece without a single file, or only in the sheet: all of it is wanted, not one part. */
const hasMusic = (piece: LibraryPiece) => !!piece.detail?.parts.length;

export async function scanWishView(locals: App.Locals, url: URL) {
	const user = feedbackUser(locals);
	if (!user) return { state: 'sign-in' as const };
	const [library, feedback] = await Promise.all([getLibrary(), getFeedback()]);
	if (!feedback?.tables.reports) return { state: 'not-set-up' as const };

	const piece = library.piecesById.get(url.searchParams.get('stueck') ?? '');
	const instrument = url.searchParams.get('instrument') ?? '';
	const flex = piece ? flexOf(piece) : null;
	const instruments = [...(flex ? [flex.instrument] : []), ...playableInstruments(config)];
	const wantedNumber = Number(url.searchParams.get('nummer'));
	const me = normalizeEmail(user.email);
	const uploads = offersOn();
	// The page is for wishes first: without what uploads add, it still works.
	const [gaps, offers] = uploads
		? await Promise.all([piece ? [] : ownGaps(library, feedback.reports, me), ownOffers(me)]).catch((cause) => (console.error('Reading the uploaded parts failed:', cause), [[], []] as const))
		: [[], []];
	return {
		state: 'ready' as const,
		/** The piece one of whose parts is missing, once chosen. */
		piece: piece && {
			id: piece.id,
			title: piece.title,
			composer: piece.composer,
			hasMusic: hasMusic(piece),
			/** Whether a member can upload the missing part. */
			takesUpload: uploads && hasMusic(piece) && takesParts(piece),
			present: [...new Set(partsThere(piece).map((part) => part.label))]
		},
		/** To find out while typing whether the archive has it. */
		archive: piece ? [] : library.pieces.map(({ id, title, composer }) => ({ id, title, composer })),
		title: formTitle(url),
		instruments,
		common: [...(flex ? [flex.instrument] : []), ...commonInstruments(config)],
		/** A flexible arrangement: its voices are asked for by number and key. */
		flex,
		voiceKey: flex?.keys.find((key) => key === url.searchParams.get('stimmung')) ?? '',
		instrument: instruments.includes(instrument) ? instrument : '',
		number: (instrument === flex?.instrument ? flex.numbers : PART_NUMBERS).find((number) => number === wantedNumber) ?? null,
		gaps,
		offers,
		mine: feedback.reports
			.filter((report) => isScanWish(report) && submitterEmail(report.reportedBy) === me)
			.sort((a, b) => b.reportedAt.localeCompare(a.reportedAt) || b.row - a.row)
			.slice(0, 20)
			.map((report) => ownWish(report, library.today))
	};
}

/** "?titel=…", what was searched for in the archive without finding it. */
const formTitle = (url: URL) => (url.searchParams.get('titel') ?? '').trim().slice(0, 150);

const ownWish = (report: Report, today: string) => ({
	id: report.id,
	pieceId: report.pieceId,
	piece: report.pieceName,
	part: report.part || t.reports.wholePiece,
	status: report.status,
	note: report.note,
	date: shortDateLabel(report.reportedAt.slice(0, 10), today, config.locale)
});

/** Sends the form: a part of the piece `pieceId`, or the whole piece named by `title`. */
export async function sendScanWish(locals: App.Locals, request: Request) {
	const user = feedbackUser(locals);
	if (!user) return fail(403, { message: t.scanWish.signInNeeded });
	const data = await request.formData();
	const wish = await readWish(data);
	if (typeof wish === 'string') return fail(400, { message: wish });
	try {
		const added = await addScanWish(user, { ...wish, comment: formText(data, 'comment', 1000) });
		return { wished: added ? ('new' as const) : ('already' as const) };
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { message: t.reports.notSetUp });
		const { status, message } = notSaved('Saving a scan wish', cause, t.scanWish.failed);
		return fail(status, { message });
	}
}

/** What is wished for, checked against the archive; a text says what's wrong. */
async function readWish(data: FormData) {
	const pieceId = formText(data, 'pieceId');
	if (!pieceId) {
		const title = formText(data, 'title', 150);
		if (!title) return t.scanWish.titleMissing;
		const composer = formText(data, 'composer', 100);
		return { kind: 'newPiece' as const, pieceId: '', pieceName: [title, composer].filter(Boolean).join(' – '), part: '', fileId: '' };
	}
	const piece = (await getLibrary()).piecesById.get(pieceId);
	if (!piece) return t.messages.noPiece;
	const of = { pieceId: piece.id, pieceName: piece.title };
	if (!hasMusic(piece)) return { ...of, kind: 'newPiece' as const, part: '', fileId: '' };

	const missing = missingPart(piece, formText(data, 'instrument'), data.get('number'), data.get('voiceKey'));
	return typeof missing === 'string' ? missing : { ...of, kind: 'missing' as const, ...missing };
}

/** The part a member names, when the piece really lacks it; a text says what's wrong. For wishes and uploads (offers.ts). */
export function missingPart(piece: LibraryPiece, instrument: string, wantedNumber: unknown, wantedKey?: unknown): { part: string; fileId: string } | string {
	const flex = flexOf(piece);
	if (flex && instrument === flex.instrument) return missingVoice(piece, flex, wantedNumber, wantedKey);
	if (!playableInstruments(config).includes(instrument)) return t.scanWish.partNeeded;
	const number = PART_NUMBERS.find((each) => String(each) === wantedNumber);
	const part = formatInstrument({ instrument, numbers: number ? [number] : [] });
	// The archive may already say it's missing (a placeholder, an empty file): then it is about that file.
	const gap = piece.detail?.parts.find((each) => each.status !== 'ok' && isPartFor(each, instrument, number));
	if (!gap && partsThere(piece).some((there) => isPartFor(there, instrument, number))) return t.scanWish.hasPart(part);
	return { part, fileId: gap?.id ?? '' };
}

/** A numbered voice in one key: "Stimme 2 in C". A file for one instrument ("Stimme 4 in C: Viola") isn't it. */
function missingVoice(piece: LibraryPiece, flex: NonNullable<ReturnType<typeof flexOf>>, wantedNumber: unknown, wantedKey: unknown): { part: string; fileId: string } | string {
	const number = flex.numbers.find((each) => String(each) === wantedNumber);
	const key = flex.keys.find((each) => each === wantedKey);
	if (!number || !key) return t.scanWish.voiceNeeded;
	const part = `${formatInstrument({ instrument: flex.instrument, numbers: [number] })} in ${key}`;
	const files = piece.detail!.parts.filter((each) => each.flex && !each.voices.length && each.flex.numbers.includes(number) && flexKey(each.flex) === key);
	if (files.some((each) => each.status === 'ok')) return t.scanWish.hasPart(part);
	return { part, fileId: files[0]?.id ?? '' };
}

/** How many gaps in their own part a member is shown at once: an invitation, not the archive's whole list. */
const MAX_OWN_GAPS = 6;

/**
 * Gaps in what this member plays, to upload if they have it: only those the archive's file names
 * mark or someone has wished for, as gaps worked out from the Besetzung are too often wrong.
 * What is played next comes first.
 */
async function ownGaps(library: Library, reports: Report[], email: string) {
	const [access, music, waiting] = await Promise.all([getAccessList(), getMusicConfig(), waitingOffers()]);
	const plays = parseInstruments(access?.membersByEmail.get(email)?.instrument ?? '', music);
	if (!plays.length) return [];
	const offered = new Set(waiting.map((offer) => gapKey(offer.pieceId, offer.part)));
	const wished = new Map<string, InstrumentChoice[]>();
	for (const report of reports) {
		if (report.kind === 'missing' && isActiveReport(report)) wished.set(report.pieceId, [...(wished.get(report.pieceId) ?? []), ...parseInstruments(report.part, music)]);
	}
	const ahead = new Set(library.concerts.filter((concert) => !isPastConcert(concert, library.today)).flatMap((concert) => concert.program.map((item) => item.pieceId)));
	const found = new Map<string, { pieceId: string; title: string; composer?: string; part: string; href: string }>();
	for (const piece of library.pieces) {
		if (!takesParts(piece)) continue;
		const marked = piece.detail!.parts.filter((part) => part.section === '' && isGap(part)).flatMap((part) => part.voices);
		for (const voice of [...marked, ...(wished.get(piece.id) ?? [])]) {
			const mine = plays.find((choice) => choice.instrument === voice.instrument && (!choice.numbers.length || !voice.numbers.length || choice.numbers.some((number) => voice.numbers.includes(number))));
			if (!mine) continue;
			const number = voice.numbers.find((each) => !mine.numbers.length || mine.numbers.includes(each));
			const missing = missingPart(piece, voice.instrument, String(number ?? ''));
			if (typeof missing === 'string' || offered.has(gapKey(piece.id, missing.part))) continue;
			const href = scanWishHref(piece.id, { instrument: voice.instrument, number });
			found.set(gapKey(piece.id, missing.part), { pieceId: piece.id, title: piece.title, composer: piece.composer, part: missing.part, href });
		}
	}
	return [...found.values()].sort((a, b) => Number(ahead.has(b.pieceId)) - Number(ahead.has(a.pieceId))).slice(0, MAX_OWN_GAPS);
}

const gapKey = (pieceId: string, part: string) => `${pieceId}|${normalize(part)}`;
