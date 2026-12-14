import { normalizeEmail } from '#lib/access/access.ts';
import { composerLine } from '#lib/repertoire/contents.ts';
import { searchText } from '#lib/music/text.ts';
import { ANSWERS, type Answer } from '#lib/signups/signups.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { isOn } from '../env.ts';
import { getLibrary, programsOf, shownDates, type Library, type LibraryConcert, type ProgramItem } from '../library.ts';
import { pieceFindables } from '../piece-search.ts';
import { recordPractice } from '../practice.ts';
import { getAccessList, getPieceNotes } from '../repertoire.ts';
import { myAnswers, saveSignup } from '../signups.ts';
import type { Scope } from '../oauth/oauth.ts';

/**
 * The MCP server's tools (docs/wiki/MCP.md). Each runs as the member who connected the app,
 * with the same reads and checks as the pages: what a page doesn't show them, no tool does.
 * Descriptions are in English for the models; results are plain JSON with links into the app.
 */

export interface ToolContext {
	locals: App.Locals;
	email: string;
	/** The app's origin, for links. */
	origin: string;
	scopes: Scope[];
}

/** A wrong argument or something the member may not do: the model is told, nothing is logged. */
export class ToolError extends Error {}

type Schema = { type: 'object'; properties: Record<string, object>; required?: string[]; additionalProperties: false };

export interface Tool {
	name: string;
	title: string;
	description: string;
	inputSchema: Schema;
	/** "write" tools need the scope the member granted on the consent page. */
	scope: Scope;
	/** Also needs this feature on, else it isn't listed. */
	feature?: Parameters<typeof isOn>[0];
	run(args: Record<string, unknown>, context: ToolContext): Promise<object>;
}

// ---------------------------------------------------------------- arguments

function text(args: Record<string, unknown>, key: string, { required = false, max = 200 } = {}): string | undefined {
	const value = args[key];
	if (value === undefined || value === null || value === '') {
		if (required) throw new ToolError(`"${key}" is required.`);
		return undefined;
	}
	if (typeof value !== 'string') throw new ToolError(`"${key}" must be a string.`);
	if (value.length > max) throw new ToolError(`"${key}" may have at most ${max} characters.`);
	return value.trim();
}

function integer(args: Record<string, unknown>, key: string, min: number, max: number, fallback?: number): number {
	const value = args[key] ?? fallback;
	if (value === undefined) throw new ToolError(`"${key}" is required.`);
	if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new ToolError(`"${key}" must be a whole number from ${min} to ${max}.`);
	return value;
}

function oneOf<T extends string>(args: Record<string, unknown>, key: string, values: readonly T[]): T | undefined {
	const value = args[key];
	if (value === undefined || value === null || value === '') return undefined;
	if (typeof value !== 'string' || !values.includes(value as T)) throw new ToolError(`"${key}" must be one of: ${values.join(', ')}.`);
	return value as T;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------- shapes

const pieceLink = (context: ToolContext, id: string) => `${context.origin}/stuecke/${encodeURIComponent(id)}`;
const dateLink = (context: ToolContext, id: string) => `${context.origin}/kalender/${encodeURIComponent(id)}`;

function programItem(item: ProgramItem, context: ToolContext) {
	return {
		title: item.title,
		...(item.composer ? { composer: item.composer } : {}),
		...(item.notes ? { notes: item.notes } : {}),
		...(item.duration ? { durationSeconds: item.duration } : {}),
		...(item.pieceId ? { pieceId: item.pieceId, url: pieceLink(context, item.pieceId) } : {})
	};
}

function dateOf(event: ShownEvent, context: ToolContext, answer?: Answer) {
	return {
		id: event.id,
		title: event.displayTitle,
		type: event.type,
		when: [event.date.long, event.date.time].filter(Boolean).join(', '),
		start: event.start,
		end: event.end,
		allDay: event.allDay,
		...(event.location ? { location: event.location } : {}),
		...(event.tentative ? { tentative: true } : {}),
		...(event.orchestra ? { orchestra: event.orchestra } : {}),
		...(event.concertId ? { concertId: event.concertId } : {}),
		...(answer ? { myAnswer: answer } : {}),
		url: dateLink(context, event.id)
	};
}

function concertLine(concert: LibraryConcert, context: ToolContext) {
	return {
		id: concert.id,
		title: concert.title,
		when: concert.label?.long ?? concert.dateText ?? '',
		...(concert.location ? { location: concert.location } : {}),
		url: dateLink(context, concert.id)
	};
}

/** A concert only if the member sees it: a calendar date by the pages' own rule, archive ones always. */
async function visibleConcert(library: Library, id: string, context: ToolContext): Promise<LibraryConcert> {
	const concert = library.concertsById.get(id);
	if (!concert) throw new ToolError(`No concert with id "${id}". Use search or list_dates to find one.`);
	if (concert.event && !(await shownDates(library, context.locals))(concert.event)) throw new ToolError(`No concert with id "${id}".`);
	return concert;
}

// ---------------------------------------------------------------- tools

const whoami: Tool = {
	name: 'whoami',
	title: 'Who am I',
	description: 'Who the connected member is in the orchestra: name, instruments, orchestras, roles, and what this connection may do. Call it first to know whose parts and dates matter.',
	inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	scope: 'read',
	async run(_args, context) {
		const member = (await getAccessList().catch(() => null))?.membersByEmail.get(normalizeEmail(context.email));
		return {
			email: context.email,
			name: member?.name ?? context.locals.access.user?.name ?? context.email,
			...(member?.instrument ? { instruments: member.instrument } : {}),
			orchestras: member?.orchestras.length ? member.orchestras : 'all',
			...(member?.groups.length ? { roles: member.groups } : {}),
			connectionMay: context.scopes,
			app: context.origin
		};
	}
};

const search: Tool = {
	name: 'search',
	title: 'Search pieces and concerts',
	description:
		'Search the orchestra’s archive: pieces by title, composer, instrument, song or note, and concerts by title, place or year. Every word must match; accents and case don’t matter. Returns ids for get_piece and get_concert.',
	inputSchema: {
		type: 'object',
		properties: {
			query: { type: 'string', description: 'Words to look for, e.g. "Bizet Carmen" or "Weihnachtskonzert 2024".', maxLength: 200 },
			limit: { type: 'integer', minimum: 1, maximum: 50, default: 10, description: 'At most this many pieces and this many concerts.' }
		},
		required: ['query'],
		additionalProperties: false
	},
	scope: 'read',
	async run(args, context) {
		const query = text(args, 'query', { required: true })!;
		const limit = integer(args, 'limit', 1, 50, 10);
		const words = searchText(query).split(/\s+/).filter(Boolean);
		const matches = (haystack: string) => words.every((word) => haystack.includes(word));
		const [library, notes] = await Promise.all([getLibrary(), getPieceNotes()]);
		const findables = pieceFindables(library, notes);
		const shown = await shownDates(library, context.locals);
		const pieces = library.pieces.filter((piece) => {
			const found = findables.get(piece.id);
			return matches(searchText(piece.search, ...(found?.instruments ?? []), ...(found?.songs ?? []), ...(found?.notes ?? [])));
		});
		const concerts = library.concerts.filter((concert) => (!concert.event || shown(concert.event)) && matches(searchText(concert.title, concert.location, concert.label?.year)));
		return {
			pieces: pieces.slice(0, limit).map((piece) => ({ id: piece.id, title: piece.title, ...(piece.composer ? { composer: composerLine(piece.composer) } : {}), url: pieceLink(context, piece.id) })),
			concerts: concerts.slice(0, limit).map((concert) => concertLine(concert, context)),
			...(pieces.length > limit || concerts.length > limit ? { more: { pieces: pieces.length, concerts: concerts.length } } : {})
		};
	}
};

const getPiece: Tool = {
	name: 'get_piece',
	title: 'Piece details',
	description: 'One piece from the archive: composer, category, current programmes, its parts (instrument files in Drive) with their status, and the concerts it was played at.',
	inputSchema: {
		type: 'object',
		properties: { id: { type: 'string', description: 'The piece id from search or a programme.', maxLength: 200 } },
		required: ['id'],
		additionalProperties: false
	},
	scope: 'read',
	async run(args, context) {
		const id = text(args, 'id', { required: true })!;
		const library = await getLibrary();
		const piece = library.piecesById.get(id);
		if (!piece) throw new ToolError(`No piece with id "${id}". Use search to find one.`);
		const notes = (await getPieceNotes().catch(() => null))?.notes.filter((note) => searchText(note.pieceName) === searchText(piece.title)).map((note) => note.text) ?? [];
		return {
			id: piece.id,
			title: piece.title,
			...(piece.composer ? { composer: piece.composer } : {}),
			...(piece.catalogue ? { catalogue: piece.catalogue } : {}),
			...(piece.category ? { category: piece.category } : {}),
			programmes: piece.programs,
			status: piece.status,
			...(piece.noScore ? { noScore: true } : {}),
			...(notes.length ? { notes } : {}),
			parts: (piece.detail?.parts ?? []).map((part) => ({ label: part.label, instruments: part.instruments, status: part.status, ...(part.subfolder ? { section: part.subfolder } : {}) })),
			playedAt: piece.playedAt.map((concertId) => library.concertsById.get(concertId)).filter((concert) => !!concert).map((concert) => concertLine(concert, context)),
			url: pieceLink(context, piece.id)
		};
	}
};

const TYPES = ['probe', 'generalprobe', 'konzert', 'sonstiges'] as const;

const listDates: Tool = {
	name: 'list_dates',
	title: 'List dates',
	description:
		'Rehearsals, dress rehearsals and concerts from the orchestra’s calendar that the member sees, in date order, with their own answer (yes, maybe, no) where sign-ups are on. Type names are German: probe (rehearsal), generalprobe (dress rehearsal), konzert (concert), sonstiges (other).',
	inputSchema: {
		type: 'object',
		properties: {
			from: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'First day, YYYY-MM-DD; default today.' },
			days: { type: 'integer', minimum: 1, maximum: 365, default: 60, description: 'How many days from `from`.' },
			type: { type: 'string', enum: [...TYPES], description: 'Only dates of this type.' },
			unanswered: { type: 'boolean', description: 'Only dates the member hasn’t answered yet.' }
		},
		additionalProperties: false
	},
	scope: 'read',
	async run(args, context) {
		const library = await getLibrary();
		if (!library.schedule.ok) throw new ToolError('The calendar can’t be read just now; try again in a minute.');
		const from = text(args, 'from', { max: 10 }) ?? library.today;
		if (!DAY.test(from)) throw new ToolError('"from" must be a day like 2026-12-24.');
		const days = integer(args, 'days', 1, 365, 60);
		const to = new Date(Date.parse(`${from}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
		const type = oneOf(args, 'type', TYPES);
		const [shown, answers] = await Promise.all([shownDates(library, context.locals), myAnswers(context.locals)]);
		const dates = library.schedule.events
			.filter((event) => event.start.slice(0, 10) >= from && event.start.slice(0, 10) < to)
			.filter((event) => (!type || event.type === type) && shown(event))
			.filter((event) => !args.unanswered || (answers && !answers[event.id] && !event.past));
		return { from, to, signups: answers !== null, dates: dates.map((event) => dateOf(event, context, answers?.[event.id])) };
	}
};

const getConcert: Tool = {
	name: 'get_concert',
	title: 'Concert details',
	description: 'One concert: date, place, orchestras, guest ensembles, its programme per orchestra (with piece ids), and its rehearsals.',
	inputSchema: {
		type: 'object',
		properties: { id: { type: 'string', description: 'The concert id from search or list_dates.', maxLength: 200 } },
		required: ['id'],
		additionalProperties: false
	},
	scope: 'read',
	async run(args, context) {
		const id = text(args, 'id', { required: true })!;
		const library = await getLibrary();
		const concert = await visibleConcert(library, id, context);
		const shown = await shownDates(library, context.locals);
		const rehearsals = (concert.event?.rehearsalIds ?? [])
			.map((rehearsal) => (library.schedule.ok ? library.schedule.byId.get(rehearsal) : undefined))
			.filter((event) => !!event && shown(event))
			.map((event) => dateOf(event!, context));
		return {
			...concertLine(concert, context),
			orchestras: concert.orchestras,
			...(concert.partners.length ? { guests: concert.partners.map((partner) => partner.name) } : {}),
			...(concert.organizer ? { organizer: concert.organizer.name } : {}),
			...(concert.sharedFrom ? { programmeOf: concert.sharedFrom } : {}),
			programmes: programsOf(concert).map((program) => ({
				...(program.orchestra ? { orchestra: program.orchestra } : {}),
				...(program.joint ? { together: true } : {}),
				pieces: program.items.map((item) => programItem(item, context))
			})),
			rehearsals
		};
	}
};

const answerDate: Tool = {
	name: 'answer_date',
	title: 'Answer a date',
	description:
		'Accept, decline or say maybe to an upcoming rehearsal or concert in the member’s name, as the date’s page does. Ask the member before calling it. Answering again replaces the earlier answer.',
	inputSchema: {
		type: 'object',
		properties: {
			id: { type: 'string', description: 'The date id from list_dates.', maxLength: 200 },
			answer: { type: 'string', enum: [...ANSWERS], description: 'yes, maybe or no.' },
			comment: { type: 'string', maxLength: 500, description: 'Optional note for the organisers, e.g. "comes 30 minutes late". Leave out to keep the earlier one.' }
		},
		required: ['id', 'answer'],
		additionalProperties: false
	},
	scope: 'write',
	feature: 'signups',
	async run(args, context) {
		const id = text(args, 'id', { required: true })!;
		const answer = oneOf(args, 'answer', ANSWERS);
		if (!answer) throw new ToolError('"answer" is required: yes, maybe or no.');
		const comment = text(args, 'comment', { max: 500 });
		const library = await getLibrary();
		const event = library.schedule.ok ? library.schedule.byId.get(id) : undefined;
		if (!event || !(await shownDates(library, context.locals))(event)) throw new ToolError(`No date with id "${id}". Use list_dates to find one.`);
		if (event.past) throw new ToolError('That date is over; only upcoming dates can be answered.');
		const user = context.locals.access.user!;
		await saveSignup({ id: event.id, label: `${event.displayTitle} · ${event.date.long}` }, user, { answer, ...(comment !== undefined ? { comment } : {}) });
		return { saved: true, date: dateOf(event, context, answer) };
	}
};

const logPractice: Tool = {
	name: 'log_practice',
	title: 'Log practice time',
	description:
		'Adds practice minutes to the member’s own practice time for today, as the practice viewer does. Only works if the member turned practice time on in their profile; a day counts at most a few hours.',
	inputSchema: {
		type: 'object',
		properties: { minutes: { type: 'integer', minimum: 1, maximum: 240, description: 'Minutes practised.' } },
		required: ['minutes'],
		additionalProperties: false
	},
	scope: 'write',
	async run(args, context) {
		const minutes = integer(args, 'minutes', 1, 240);
		if (!(await recordPractice(context.email, minutes * 60))) {
			throw new ToolError(`Practice time is off for this member. They can turn it on under ${context.origin}/profil#daten.`);
		}
		return { saved: true, minutes };
	}
};

export const TOOLS: Tool[] = [whoami, search, getPiece, listDates, getConcert, answerDate, logPractice];

/** The tools this connection may see: a write tool needs the scope, a feature tool the feature. */
export const toolsFor = (scopes: readonly Scope[]) => TOOLS.filter((tool) => (!tool.feature || isOn(tool.feature)) && (tool.scope === 'read' || scopes.includes('write')));

/** For tools/list: what the protocol shows of a tool. */
export function describe(tool: Tool) {
	const write = tool.scope === 'write';
	return {
		name: tool.name,
		title: tool.title,
		description: tool.description,
		inputSchema: tool.inputSchema,
		annotations: { title: tool.title, readOnlyHint: !write, destructiveHint: false, idempotentHint: !write || tool.name === 'answer_date', openWorldHint: false }
	};
}
