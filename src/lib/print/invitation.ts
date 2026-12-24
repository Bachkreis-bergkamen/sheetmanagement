import type { Bilingual, PublicConcert } from '#lib/server/public-concerts.ts';
import type { DateParts } from '#lib/events/format.ts';
import { LANGUAGE } from '#lib/i18n/index.ts';
import * as t from '#lib/i18n/texts.ts';

/**
 * Inviting friends and family to a concert (#608): what the picture (invite-poster.ts) and the
 * text beside it say. Only what the public feed says about the concert.
 */
export interface Invitation {
	title: string;
	/** "1. März 2027", large on the picture; without a weekday the date as it is. */
	day: string;
	weekday?: string;
	/** "17:00". */
	starts?: string;
	/** "Stadthalle", and "Hauptstraße 1, Musterstadt" when the calendar has it. */
	place?: string;
	address?: string;
	/** Guest choirs and orchestras by their full names. */
	partners: string[];
	pieces: { composer?: string; title: string }[];
	ticketNote?: string;
	ticketUrl?: string;
}

const pick = (text: Bilingual | undefined) => (LANGUAGE === 'en' ? (text?.en ?? text?.de) : (text?.de ?? text?.en));

/** The part of a published concert that a guest needs. */
export function invitationTo(concert: Omit<PublicConcert, 'slug'>, date: Pick<DateParts, 'long' | 'time'>): Invitation {
	// "Montag, 1. März 2027": the day is written large, its name goes with the time.
	const [, weekday, day] = /^(\p{L}+),? (.*\d.*)$/u.exec(date.long) ?? [];
	const [place, ...address] = concert.location?.split(/\s*,\s*/).filter(Boolean) ?? [];
	return {
		title: concert.title,
		day: day ?? date.long,
		weekday,
		// "17:00 – 19:00": guests need to know when it starts.
		starts: date.time.split(/\s*–\s*/)[0] || undefined,
		place,
		address: address.join(', ') || undefined,
		partners: concert.partners.map((partner) => partner.name),
		pieces: concert.program.map(({ composer, title }) => ({ ...(composer ? { composer } : {}), title })),
		ticketNote: pick(concert.ticketNote),
		ticketUrl: concert.ticketUrl
	};
}

/** "Montag, 17:00 Uhr". */
export const timeOf = ({ weekday, starts }: Invitation) => [weekday, starts && t.factsPrint.startTime(starts)].filter(Boolean).join(', ');

const pieceText = (piece: Invitation['pieces'][number]) => [piece.composer, piece.title].filter(Boolean).join(': ');

/** As many pieces as the picture can name; with more, it names composers instead. */
const PIECES = 5;
const COMPOSERS = 6;

/** What is played, line by line for the picture. */
export function programLines(pieces: Invitation['pieces']): string[] {
	if (pieces.length <= PIECES) return pieces.map(pieceText);
	// Of several composers the first one stands for the piece; "Traditional" is nobody's name.
	const composers = [...new Set(pieces.flatMap((piece) => piece.composer?.split(/\s*,\s*/)[0] || []))].filter((name) => !/^(trad|anon)/i.test(name));
	return composers.length ? [t.concertInvite.musicBy(composers.slice(0, COMPOSERS), composers.length > COMPOSERS)] : pieces.slice(0, PIECES).map(pieceText);
}

/** The message that goes with the picture, for the member to change before sending it. */
export function invitationText(invitation: Invitation): string {
	const { title, day, weekday, starts, place, address, partners, pieces, ticketNote, ticketUrl } = invitation;
	const when = [[weekday, day].filter(Boolean).join(', '), starts && t.factsPrint.startTime(starts)].filter(Boolean).join(', ');
	const groups = [
		[t.concertInvite.greeting],
		[[title, partners.length && t.partners.with(partners)].filter(Boolean).join(' '), when, [place, address].filter(Boolean).join(', ')],
		pieces.length ? [t.concertInvite.weplay, ...pieces.map((piece) => `– ${pieceText(piece)}`)] : [],
		[ticketNote, ticketUrl]
	];
	return groups
		.map((group) => group.filter(Boolean).join('\n'))
		.filter(Boolean)
		.join('\n\n');
}
