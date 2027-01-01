import { isHttpError } from '@sveltejs/kit';
import { addDays } from '#lib/days.ts';
import { normalizeEmail, type Access, type Right } from '#lib/access/access.ts';
import { composerLine } from '#lib/repertoire/contents.ts';
import { searchText } from '#lib/music/text.ts';
import { ANSWERS, type Answer } from '#lib/signups/signups.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { isOn } from '../env.ts';
import { SheetLayoutError } from '../sheet-writes.ts';
import { askedDates, getLibrary, programsOf, shownDates, type Library, type LibraryConcert, type ProgramItem } from '../library.ts';
import { pieceFindables } from '../piece-search.ts';
import { recordPractice } from '../practice.ts';
import { getAccessList, getPieceNotes } from '../repertoire.ts';
import { myAnswers, saveSignup } from '../signups.ts';
import { youtubeEnabled } from '../youtube.ts';
import type { Scope } from '../oauth/oauth.ts';
import { fillGaps, GAP_FIELDS, listGaps, MAX_FILLED, MAX_SEARCHED, searchRecordings, USUAL_GAPS } from './piece-gaps.ts';
import { listHistory, MAX_PROGRAMME, MAX_SAVED, saveConcerts, saveTrips, type ConcertEntry, type TripEntry } from './history.ts';
import { beginUpload, FolderError, liveBoard } from '../piece-folder.ts';
import { nextSheets, proposeSplits, splitsEnabled, type SplitEntry } from '../part-splits.ts';
import { MAX_REMARK, nextTitlePages, saveTitlePages, titlePagesEnabled, type TitleEntry } from '../title-pages.ts';
import { MAX_SPLIT_PARTS } from '#lib/music/board/split-proposal.ts';
import { appPath, PageError, pagesFor, readPage, submitForm, type FieldValue } from './pages.ts';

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
	/** SvelteKit's fetch of the request, which passes its bearer token on: the page tools go through it. */
	fetch: typeof fetch;
}

/** A wrong argument or something the member may not do: the model is told, nothing is logged. */
export class ToolError extends Error {}

/** A result with pictures: each file's data as text right before its picture. */
export class WithPictures {
	constructor(
		readonly value: object,
		readonly pictures: { about: object; type: string; data: string }[]
	) {}

	/** For the REST API: everything in one JSON. */
	toJSON() {
		return { ...this.value, pictures: this.pictures };
	}
}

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
	/** Only for members with this right, else it isn't listed. */
	right?: Right;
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
	description:
		'Who the connected member is in the orchestra: name, instruments, orchestras, roles, their rights in the app, and what this connection may do. Call it first to know whose parts and dates matter and which organiser pages they can use.',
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
			rights: [...context.locals.access.rights],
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
			unanswered: { type: 'boolean', description: 'Only dates waiting for the member’s answer: not answered yet, and only of their own orchestras.' }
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
		const to = addDays(from, days);
		const type = oneOf(args, 'type', TYPES);
		const [shown, asked, answers] = await Promise.all([shownDates(library, context.locals), askedDates(library, context.locals), myAnswers(context.locals)]);
		const dates = library.schedule.events
			.filter((event) => event.start.slice(0, 10) >= from && event.start.slice(0, 10) < to)
			.filter((event) => (!type || event.type === type) && shown(event))
			.filter((event) => !args.unanswered || (answers && !answers[event.id] && !event.past && asked(event)));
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
			throw new ToolError(`Practice time is off for this member. They can turn it on under ${context.origin}/ueben/zeit.`);
		}
		return { saved: true, minutes };
	}
};

// ---------------------------------------------------------------- every page

/** A page tool's own refusals as tool errors, for the model to read. */
async function pageCall<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch (cause) {
		if (cause instanceof PageError) throw new ToolError(cause.message);
		throw cause;
	}
}

const listPages: Tool = {
	name: 'list_pages',
	title: 'List the app’s pages',
	description:
		'The areas of the app this member can open, with what each is for: trips, lending instruments, Dienste, polls, photo album, Kummerkasten, tickets, attendance, the archive, admin and more, depending on their rights and what the orchestra turned on. {id} stands for an id found on the page above it. Read any of them with read_page.',
	inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	scope: 'read',
	async run(_args, context) {
		return { pages: pagesFor(context.locals.access).map((page) => ({ ...page, url: `${context.origin}${page.path}` })) };
	}
};

const readPageTool: Tool = {
	name: 'read_page',
	title: 'Read a page',
	description:
		'Reads any page of the app as the member sees it: its data as JSON and, with forms: true, the forms on it (action name, fields with names, types, allowed options and current values). Works for every part of the app the member may open, e.g. /fahrten, /fahrten/{id}/transport, /leihinstrumente, /kalender/{id}/dienste, /termine/{id}. Also reads files and endpoints such as /fahrten/{id}/auswertung/{liste}.csv. Long lists are cut; open a more specific page then. Links inside the data are paths for further read_page calls.',
	inputSchema: {
		type: 'object',
		properties: {
			path: { type: 'string', maxLength: 500, description: 'A path inside the app, with its query if any, e.g. "/fahrten/abc123" or "/stuecke?q=Mozart".' },
			// Off by default: the forms come from the rendered page, which runs its loads a second time.
			forms: { type: 'boolean', default: false, description: 'Also list the page’s forms. Turn on before submit_form.' }
		},
		required: ['path'],
		additionalProperties: false
	},
	scope: 'read',
	async run(args, context) {
		const path = text(args, 'path', { required: true, max: 500 })!;
		if (args.forms !== undefined && typeof args.forms !== 'boolean') throw new ToolError('"forms" must be true or false.');
		return pageCall(async () => readPage(context.fetch, appPath(path, context.origin), { forms: args.forms === true }));
	}
};

const submitFormTool: Tool = {
	name: 'submit_form',
	title: 'Send a page’s form',
	description:
		'Sends one of a page’s forms as the member, exactly as the page’s button does, with the same checks and rights: sign up for a trip, lend an instrument, take a Dienst, answer a poll, record attendance, edit a programme and everything else the app’s pages can do. Call read_page with forms: true first and use a form’s action and field names from there, keeping its hidden fields. Ask the member before sending anything that changes data, and say what it will change. Checkboxes: true or false; several values of one name: a list.',
	inputSchema: {
		type: 'object',
		properties: {
			path: { type: 'string', maxLength: 500, description: 'The page the form is on (or the path read_page gave for the form or its button, if any).' },
			action: { type: 'string', maxLength: 100, description: 'The form’s action from read_page, e.g. "lend". Leave out for the page’s default action.' },
			fields: {
				type: 'object',
				description: 'The form’s fields by name: text, numbers, true/false for a checkbox, a list for several values of one name.',
				additionalProperties: { anyOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }, { type: 'null' }, { type: 'array', items: { type: ['string', 'number'] } }] }
			}
		},
		required: ['path'],
		additionalProperties: false
	},
	scope: 'write',
	async run(args, context) {
		const path = text(args, 'path', { required: true, max: 500 })!;
		const action = (text(args, 'action', { max: 100 }) ?? '').replace(/^\?\//, '');
		const fields = args.fields ?? {};
		if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) throw new ToolError('"fields" must be an object of field names and values.');
		for (const [name, value] of Object.entries(fields)) {
			const ok = value === null || ['string', 'number', 'boolean'].includes(typeof value) || (Array.isArray(value) && value.every((entry) => typeof entry === 'string' || typeof entry === 'number'));
			if (!ok) throw new ToolError(`Field "${name}" must be text, a number, true/false or a list.`);
		}
		const url = await pageCall(async () => appPath(path, context.origin));
		const result = await pageCall(() => submitForm(context.fetch, url, action, fields as Record<string, FieldValue>));
		if (!result.ok) {
			// What the page gave besides its message, e.g. the field it means.
			const more = result.data && typeof result.data === 'object' ? Object.fromEntries(Object.entries(result.data).filter(([key, value]) => key !== 'message' && value !== result.message)) : {};
			throw new ToolError(`Not done (${result.status}): ${result.message ?? 'the page refused it.'}${Object.keys(more).length ? ` ${JSON.stringify(more)}` : ''}`);
		}
		return result;
	}
};

// ---------------------------------------------------------------- the pieces' gaps

/** A list of strings, each once. */
function names(args: Record<string, unknown>, key: string, max: number): string[] | undefined {
	const value = args[key];
	if (value === undefined || value === null) return undefined;
	if (!Array.isArray(value) || !value.length || value.some((entry) => typeof entry !== 'string' || !entry.trim())) throw new ToolError(`"${key}" must be a list of texts.`);
	if (value.length > max) throw new ToolError(`"${key}" may have at most ${max} entries.`);
	return [...new Set((value as string[]).map((entry) => entry.trim()))];
}

const pieceGaps: Tool = {
	name: 'piece_gaps',
	title: 'Pieces with missing details',
	description:
		'The archive’s pieces whose details have gaps, short: title, what is known, and what is missing. The first page also gives the genres the archive uses. Titles name pieces for find_recordings and fill_pieces; a piece whose title isn’t unique also has an id.',
	inputSchema: {
		type: 'object',
		properties: {
			fields: { type: 'array', items: { type: 'string', enum: [...GAP_FIELDS] }, description: `Only gaps in these; default ${USUAL_GAPS.join(', ')}.` },
			limit: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
			offset: { type: 'integer', minimum: 0, maximum: 10_000, default: 0, description: 'nextOffset of the page before. Filled pieces drop out of the list.' }
		},
		additionalProperties: false
	},
	scope: 'read',
	right: 'stuecke.bearbeiten',
	async run(args) {
		const fields = names(args, 'fields', GAP_FIELDS.length) ?? USUAL_GAPS;
		const unknown = fields.find((field) => !(GAP_FIELDS as readonly string[]).includes(field));
		if (unknown) throw new ToolError(`"fields" may name: ${GAP_FIELDS.join(', ')}.`);
		return listGaps({ fields: fields as typeof USUAL_GAPS, limit: integer(args, 'limit', 1, 100, 50), offset: integer(args, 'offset', 0, 10_000, 0) });
	}
};

const findRecordingsTool: Tool = {
	name: 'find_recordings',
	title: 'Find recordings of pieces',
	description:
		'YouTube videos of pieces in the archive, up to three each, best first; "fits" when title and composer or arranger match. With otherArrangement the length isn’t the archive’s version. The whole app has about 100 searches a day: ask only for pieces that miss a recording, and stop at spentForToday.',
	inputSchema: {
		type: 'object',
		properties: { pieces: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: MAX_SEARCHED, description: 'Titles from piece_gaps.' } },
		required: ['pieces'],
		additionalProperties: false
	},
	scope: 'read',
	right: 'stuecke.bearbeiten',
	async run(args) {
		if (!youtubeEnabled()) throw new ToolError('This app has no key for YouTube, so it can’t search for recordings.');
		const pieces = names(args, 'pieces', MAX_SEARCHED);
		if (!pieces) throw new ToolError('"pieces" is required.');
		return searchRecordings(pieces);
	}
};

const fillPiecesTool: Tool = {
	name: 'fill_pieces',
	title: 'Fill in missing details',
	description:
		'Writes missing details of many pieces at once. Only empty fields are filled; nothing is overwritten, and what was skipped comes back with the reason. Each call is one step that can be undone on /stuecke/komponisten. Ask the member before the first call; their yes may cover a whole run.',
	inputSchema: {
		type: 'object',
		properties: {
			pieces: {
				type: 'array',
				minItems: 1,
				maxItems: MAX_FILLED,
				items: {
					type: 'object',
					properties: {
						piece: { type: 'string', description: 'Title (or id) from piece_gaps.' },
						composer: { type: 'string', description: 'Full names, several with commas.' },
						arranger: { type: 'string' },
						genre: { type: 'string', description: 'One of the archive’s genres, or several with commas.' },
						catalogue: { type: 'string', description: 'E.g. "Op. 46", "KV 525", "BWV 1068".' },
						duration: { type: 'string', description: 'E.g. "7:30".' },
						recording: { type: 'string', description: 'A YouTube video id; several as lines "1. Satz <link>". Its length is added.' },
						subtitle: { type: 'string' },
						publisher: { type: 'string' },
						contents: { type: 'string', description: 'A medley’s songs, one per line: "Habanera – Bizet".' }
					},
					required: ['piece'],
					additionalProperties: false
				}
			}
		},
		required: ['pieces'],
		additionalProperties: false
	},
	scope: 'write',
	right: 'stuecke.bearbeiten',
	async run(args, context) {
		const { pieces } = args;
		if (!Array.isArray(pieces) || !pieces.length || pieces.length > MAX_FILLED) throw new ToolError(`"pieces" must be a list of 1 to ${MAX_FILLED} pieces.`);
		const allowed: readonly string[] = ['piece', ...GAP_FIELDS];
		for (const entry of pieces) {
			if (!entry || typeof entry !== 'object' || typeof entry.piece !== 'string' || !entry.piece.trim()) throw new ToolError('Each entry of "pieces" needs a "piece", its title.');
			const wrong = Object.entries(entry).find(([key, value]) => !allowed.includes(key) || typeof value !== 'string');
			if (wrong) throw new ToolError(`"${wrong[0]}" of "${entry.piece}" must be one of ${allowed.join(', ')}, as text.`);
		}
		const result = await fillGaps(pieces);
		if ('problem' in result) throw new ToolError(`Nothing was filled: ${result.problem}${result.skipped?.length ? ` ${JSON.stringify(result.skipped)}` : ''}`);
		return { ...result, url: `${context.origin}/stuecke/komponisten` };
	}
};

// ---------------------------------------------------------------- the orchestra's past

type Kind = 'string' | 'boolean' | 'strings' | 'programme' | 'parts';

/** A list of entries whose fields have the kinds given; anything else is said to the model. */
function entriesOf<T>(args: Record<string, unknown>, key: string, kinds: Record<string, Kind>, max: number, where = key): T[] {
	const list = args[key];
	if (!Array.isArray(list) || !list.length || list.length > max) throw new ToolError(`"${where}" must be a list of 1 to ${max} entries.`);
	return list.map((entry) => {
		if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new ToolError(`Each entry of "${where}" must be an object.`);
		return Object.fromEntries(
			Object.entries(entry).map(([field, value]) => {
				const kind = Object.hasOwn(kinds, field) ? kinds[field] : undefined;
				if (!kind) throw new ToolError(`"${field}" isn’t a field of "${where}"; there are: ${Object.keys(kinds).join(', ')}.`);
				if (kind === 'programme') return [field, entriesOf(entry, field, { piece: 'string', composer: 'string', orchestra: 'string', notes: 'string', new: 'boolean' }, MAX_PROGRAMME, `${where}.${field}`)];
				if (kind === 'parts') return [field, partsOf(entry)];
				if (kind === 'strings') return [field, names(entry, field, 20)];
				if (typeof value !== kind) throw new ToolError(`"${field}" in "${where}" must be ${kind === 'boolean' ? 'true or false' : 'a text'}.`);
				if (typeof value === 'string' && value.length > (field === 'note' ? 2000 : 200)) throw new ToolError(`"${field}" in "${where}" is too long.`);
				return [field, typeof value === 'string' ? value.trim() : value];
			})
		) as T;
	});
}

/** The parts of a file to split, each with its name and pages. */
function partsOf(entry: object): { part: string; pages: string }[] {
	const parts = entriesOf<{ part?: string; pages?: string }>(entry as Record<string, unknown>, 'parts', { part: 'string', pages: 'string' }, MAX_SPLIT_PARTS, 'files.parts');
	return parts.map(({ part, pages }) => {
		if (!part || !pages) throw new ToolError('Each entry of "files.parts" needs "part" and "pages".');
		return { part, pages };
	});
}

/** What the write layer refuses with a reason is for the model to read. */
async function saved<T extends object>(work: () => Promise<T>): Promise<T> {
	try {
		return await work();
	} catch (cause) {
		if (cause instanceof SheetLayoutError) throw new ToolError(cause.message);
		if (isHttpError(cause)) throw new ToolError(cause.body.message);
		throw cause;
	}
}

const CORRECT = { type: 'boolean', description: 'Also replace what is filled in. Only after the member agreed to exactly this change.' };

const history: Tool = {
	name: 'history',
	title: 'All concerts and trips',
	description:
		'Every concert and trip the app knows, short, newest first, to compare with other sources: date (as exact as known), title, place, orchestras, number of pieces in the programme. A field left out is missing. "ahead" ones can’t be changed with save_concerts and save_trips. get_concert has a programme.',
	inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	scope: 'read',
	right: 'archiv.bearbeiten',
	run: (_args, context) => listHistory(context.locals)
};

const saveConcertsTool: Tool = {
	name: 'save_concerts',
	title: 'Add and complete past concerts',
	description:
		'Adds past concerts (no id) and fills gaps in known ones (id from history), up to 20 per call. Only empty fields are filled and a date only made more exact; pieces are added to the end of a programme. What was skipped comes back with the reason, also a concert that may be there already. Ask the member before the first call; their yes may cover a whole run.',
	inputSchema: {
		type: 'object',
		properties: {
			concerts: {
				type: 'array',
				minItems: 1,
				maxItems: MAX_SAVED,
				items: {
					type: 'object',
					properties: {
						id: { type: 'string', description: 'From history; leave out for a new concert.' },
						title: { type: 'string', description: 'E.g. "Herbstkonzert".' },
						date: { type: 'string', description: 'As exact as known: "2008-04-26", "1997-04" or "1997".' },
						place: { type: 'string', description: 'Written as in history if it is there.' },
						orchestra: { type: 'string', description: 'One of history’s orchestras, or several with commas.' },
						programme: {
							type: 'array',
							maxItems: MAX_PROGRAMME,
							description: 'Pieces in the order played.',
							items: {
								type: 'object',
								properties: {
									piece: { type: 'string', description: 'Its title in the archive; an unknown one is added without sheet music.' },
									composer: { type: 'string', description: 'For a piece the archive lacks.' },
									orchestra: { type: 'string', description: 'Only if not all of the concert’s orchestras play it.' },
									notes: { type: 'string', description: 'E.g. "2. Satz" or a soloist.' },
									new: { type: 'boolean', description: 'It is none of the similar pieces a call gave back.' }
								},
								required: ['piece'],
								additionalProperties: false
							}
						},
						correct: CORRECT,
						separate: { type: 'boolean', description: 'It is another concert than the similar ones a call gave back.' }
					},
					additionalProperties: false
				}
			}
		},
		required: ['concerts'],
		additionalProperties: false
	},
	scope: 'write',
	right: 'archiv.bearbeiten',
	async run(args, context) {
		const kinds = { id: 'string', title: 'string', date: 'string', place: 'string', orchestra: 'string', programme: 'programme', correct: 'boolean', separate: 'boolean' } as const;
		const concerts = entriesOf<ConcertEntry>(args, 'concerts', kinds, MAX_SAVED);
		return saved(() => saveConcerts(context.locals, concerts));
	}
};

const saveTripsTool: Tool = {
	name: 'save_trips',
	title: 'Add and complete past trips',
	description:
		'Adds past trips (no id) and fills gaps in known ones (id from history), up to 20 per call. Only empty fields are filled and days only made more exact; what was skipped comes back with the reason, also a trip that may be there already. Ask the member before the first call; their yes may cover a whole run.',
	inputSchema: {
		type: 'object',
		properties: {
			trips: {
				type: 'array',
				minItems: 1,
				maxItems: MAX_SAVED,
				items: {
					type: 'object',
					properties: {
						id: { type: 'string', description: 'From history; leave out for a new trip.' },
						title: { type: 'string', description: 'E.g. "Peru 2015".' },
						kind: { type: 'string', enum: ['konzertfahrt', 'probenfahrt'], description: 'Default konzertfahrt.' },
						from: { type: 'string', description: 'First day, as exact as known: "2015-06-01", "1997-10" or "2001". Never make up days.' },
						to: { type: 'string', description: 'Last day, as exact as from; leave out if only one month or year is known.' },
						places: { type: 'array', items: { type: 'string' }, maxItems: 20, description: 'All of its places in order, "Lima, Peru".' },
						orchestra: { type: 'string', description: 'Only if not all orchestras went.' },
						note: { type: 'string', maxLength: 2000, description: 'A few sentences members read: what they did, whom they met. German.' },
						correct: CORRECT,
						separate: { type: 'boolean', description: 'It is another trip than the similar ones a call gave back.' }
					},
					additionalProperties: false
				}
			}
		},
		required: ['trips'],
		additionalProperties: false
	},
	scope: 'write',
	feature: 'trips',
	right: 'fahrten.bearbeiten',
	async run(args, context) {
		const kinds = { id: 'string', title: 'string', kind: 'string', from: 'string', to: 'string', places: 'strings', orchestra: 'string', note: 'string', correct: 'boolean', separate: 'boolean' } as const;
		const trips = entriesOf<TripEntry>(args, 'trips', kinds, MAX_SAVED);
		const result = await saved(() => saveTrips(context.locals, trips));
		if ('problem' in result) throw new ToolError(result.problem);
		return result;
	}
};

// ---------------------------------------------------------------- piles of parts

/** Base64 in pieces, as a call can't take hundreds of thousands of arguments. */
function base64(bytes: Uint8Array): string {
	let text = '';
	for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(text);
}

const splitSheets: Tool = {
	name: 'split_sheets',
	title: 'Percussion files to split',
	description:
		'The next percussion files that may hold several parts in one PDF, up to 8, each with one picture of the tops of its pages (the page number is on yellow at the bottom right of each). "alsoThere": other percussion files of the piece. Send a proposal for each with propose_splits, then call this again until "left" is 0 and no files come. "notPrepared" files first need their pictures drawn: the member does that on /stuecke/aufteilen in the browser.',
	inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	scope: 'read',
	right: 'archiv.bearbeiten',
	async run(_args, context) {
		if (!splitsEnabled()) throw new ToolError('This app can’t write to Drive or has no storage for the pictures, so it can’t split files.');
		const { left, notPrepared, files } = await nextSheets();
		const value = { files: files.length, left, ...(notPrepared ? { notPrepared } : {}), url: `${context.origin}/stuecke/aufteilen` };
		return new WithPictures(value, files.flatMap(({ about, sheet }) => (sheet ? [{ about, type: sheet.type, data: base64(sheet.bytes) }] : [])));
	}
};

const proposeSplitsTool: Tool = {
	name: 'propose_splits',
	title: 'Propose how to split files',
	description:
		'Saves for each file from split_sheets which pages are which part. Nothing changes in Drive: the member checks the proposals on /stuecke/aufteilen and accepts them there. Every page belongs in a part or in leaveOut. A second proposal for a file replaces the first. What couldn’t be taken comes back with the reason.',
	inputSchema: {
		type: 'object',
		properties: {
			files: {
				type: 'array',
				minItems: 1,
				maxItems: 20,
				items: {
					type: 'object',
					properties: {
						file: { type: 'string', description: 'The file id from split_sheets.' },
						parts: {
							type: 'array',
							maxItems: MAX_SPLIT_PARTS,
							description: 'One part alone with all pages only gives the file its right name.',
							items: {
								type: 'object',
								properties: {
									part: { type: 'string', description: 'As the archive names it, in German: "Percussion 1", "Mallet Percussion", "Pauke", "Drumset", "Glockenspiel".' },
									pages: { type: 'string', description: 'In the order they are played: "1-2", or "1, 3, 2" if they were scanned in the wrong order.' }
								},
								required: ['part', 'pages'],
								additionalProperties: false
							}
						},
						leaveOut: { type: 'string', description: 'Pages no part needs, e.g. "7": blank, or the same page twice.' },
						keep: { type: 'boolean', description: 'The file is one part under the right name: it stays, and isn’t asked about again. Without parts.' },
						unsure: { type: 'boolean', description: 'The member should look closely; say why in note.' },
						note: { type: 'string', maxLength: 500, description: 'For the member, German, one short sentence.' }
					},
					required: ['file'],
					additionalProperties: false
				}
			}
		},
		required: ['files'],
		additionalProperties: false
	},
	scope: 'write',
	right: 'archiv.bearbeiten',
	async run(args, context) {
		if (!splitsEnabled()) throw new ToolError('This app can’t split files.');
		const files = entriesOf<SplitEntry>(args, 'files', { file: 'string', parts: 'parts', leaveOut: 'string', keep: 'boolean', unsure: 'boolean', note: 'string' }, 20);
		if (files.some(({ file }) => !file)) throw new ToolError('Each entry of "files" needs "file", its id.');
		return { ...(await saved(() => proposeSplits(files))), url: `${context.origin}/stuecke/aufteilen` };
	}
};

// ---------------------------------------------------------------- a better version of a part

const replaceFile: Tool = {
	name: 'replace_file',
	title: 'Replace a PDF in the archive',
	description:
		'Puts a better version of a part (or score) in the place of a PDF a piece already has. Name and links stay, and the old version is kept: "Original zurückholen" on the piece’s Noten page brings it back. Two calls with an upload between them: first with "size", which answers with "uploadTo"; send the PDF’s bytes there yourself with one HTTP PUT (Content-Type application/pdf, no other sign-in; the address is for this file only, so show it to nobody); then call again with "uploaded": true, so the app reads the folder again. File ids are on read_page /stuecke/{piece}/noten. Ask the member first and name the file; their yes may cover several.',
	inputSchema: {
		type: 'object',
		properties: {
			piece: { type: 'string', description: 'The piece id from search.' },
			file: { type: 'string', description: 'The id of the PDF to replace.' },
			size: { type: 'integer', minimum: 1, description: 'The new PDF’s size in bytes, for the first call.' },
			uploaded: { type: 'boolean', description: 'true once the PDF has been sent.' }
		},
		required: ['piece', 'file'],
		additionalProperties: false
	},
	scope: 'write',
	right: 'archiv.bearbeiten',
	async run(args, context) {
		const piece = text(args, 'piece', { required: true })!;
		const file = text(args, 'file', { required: true })!;
		if (args.uploaded !== undefined && typeof args.uploaded !== 'boolean') throw new ToolError('"uploaded" must be true or false.');
		const url = `${pieceLink(context, piece)}/noten`;
		try {
			if (args.uploaded) {
				const board = await liveBoard(context.locals, piece);
				const now = board && [...board.slots.flatMap((slot) => slot.files), ...board.loose].find((each) => each.id === file);
				if (!now) throw new ToolError('The piece’s folder has no such file now.');
				return { file: now.fileName, oldVersionKept: !!now.straightened, url };
			}
			const size = integer(args, 'size', 1, Number.MAX_SAFE_INTEGER);
			const upload = await beginUpload(context.locals, piece, { name: '', size, revise: file }, context.origin);
			return { file: upload.name, uploadTo: upload.url, url };
		} catch (cause) {
			if (cause instanceof FolderError) throw new ToolError(cause.message);
			throw cause;
		}
	}
};

// ---------------------------------------------------------------- title pages

const titlePagesTool: Tool = {
	name: 'title_pages',
	title: 'Title pages to read',
	description:
		'The next pieces that miss a composer or arranger but have notes in the archive, up to 8, each with what is known and one picture: on the left the top of a part’s first page and of the score’s second page, on the right the score’s whole first page (what a piece doesn’t have is left out). Send what they print with save_title_pages, then call this again until "left" is 0 and no pieces come. "notPrepared" pieces first need their pictures drawn: the member does that on /stuecke/angaben/titelseiten in the browser.',
	inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	scope: 'read',
	right: 'stuecke.bearbeiten',
	async run(_args, context) {
		if (!titlePagesEnabled()) throw new ToolError('This app has no storage for the pictures.');
		const { left, notPrepared, pieces } = await nextTitlePages();
		const value = { pieces: pieces.length, left, ...(notPrepared ? { notPrepared } : {}), url: `${context.origin}/stuecke/angaben/titelseiten` };
		return new WithPictures(value, pieces.flatMap(({ about, picture }) => (picture ? [{ about, type: picture.type, data: base64(picture.bytes) }] : [])));
	}
};

const saveTitlePagesTool: Tool = {
	name: 'save_title_pages',
	title: 'Save what title pages print',
	description:
		'Saves what you read on the pictures from title_pages. Only empty fields are filled, and each call is one step that can be undone on /stuecke/komponisten. Send every piece you were shown, also with nothing but its title when the notes add nothing (an original has no arranger): it isn’t asked about again. Ask the member before the first call; their yes may cover a whole run.',
	inputSchema: {
		type: 'object',
		properties: {
			pieces: {
				type: 'array',
				minItems: 1,
				maxItems: 20,
				items: {
					type: 'object',
					properties: {
						piece: { type: 'string', description: 'Title (or id) from title_pages.' },
						composer: { type: 'string', description: 'Full names, several with commas.' },
						arranger: { type: 'string', description: 'Only the name, without "arr." or "bearb. von"; several with commas.' },
						publisher: { type: 'string' },
						subtitle: { type: 'string' },
						remark: { type: 'string', maxLength: MAX_REMARK, description: 'Where the notes contradict what is known, e.g. another composer. For the member, German, one short sentence.' }
					},
					required: ['piece'],
					additionalProperties: false
				}
			}
		},
		required: ['pieces'],
		additionalProperties: false
	},
	scope: 'write',
	right: 'stuecke.bearbeiten',
	async run(args, context) {
		if (!titlePagesEnabled()) throw new ToolError('This app has no storage for the pictures.');
		const pieces = entriesOf<TitleEntry>(args, 'pieces', { piece: 'string', composer: 'string', arranger: 'string', publisher: 'string', subtitle: 'string', remark: 'string' }, 20);
		if (pieces.some(({ piece }) => !piece)) throw new ToolError('Each entry of "pieces" needs "piece", its title.');
		const result = await saved(() => saveTitlePages(pieces));
		if ('problem' in result) throw new ToolError(`Nothing was saved: ${result.problem}`);
		return { ...result, url: `${context.origin}/stuecke/angaben/titelseiten` };
	}
};

export const TOOLS: Tool[] = [whoami, search, getPiece, listDates, getConcert, listPages, readPageTool, pieceGaps, findRecordingsTool, titlePagesTool, history, splitSheets, answerDate, logPractice, submitFormTool, fillPiecesTool, saveTitlePagesTool, saveConcertsTool, saveTripsTool, proposeSplitsTool, replaceFile];

/** The tools this member's connection may see: a write tool needs the scope, others a feature or a right. */
export const toolsFor = (scopes: readonly Scope[], access: Pick<Access, 'rights'>) =>
	TOOLS.filter((tool) => (!tool.feature || isOn(tool.feature)) && (!tool.right || access.rights.has(tool.right)) && (tool.scope === 'read' || scopes.includes('write')));

/** For tools/list: what the protocol shows of a tool. */
export function describe(tool: Tool) {
	const write = tool.scope === 'write';
	return {
		name: tool.name,
		title: tool.title,
		description: tool.description,
		inputSchema: tool.inputSchema,
		// submit_form reaches every action, deleting ones too; replace_file keeps the old version.
		annotations: { title: tool.title, readOnlyHint: !write, destructiveHint: tool.name === 'submit_form', idempotentHint: !write || tool.name === 'answer_date' || ['fill_pieces', 'save_concerts', 'save_trips', 'propose_splits', 'save_title_pages'].includes(tool.name), openWorldHint: false }
	};
}
