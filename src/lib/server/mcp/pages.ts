import { unflatten } from 'devalue';
import type { Access, Right } from '#lib/access/access.ts';
import type { Feature } from '#lib/features.ts';
import { isOn } from '../env.ts';
import { openToApps, PAGE_TOOL_HEADER, pageToolKey } from '../oauth/member.ts';
import { formsOf, type PageForm } from './forms.ts';

/**
 * The page tools (docs/wiki/MCP.md): an app reads any page of the app and sends its forms, as
 * the member. They go through the app's own pages with the connection's token (SvelteKit's fetch
 * passes it on, and `handle` turns it into the member's access), so every check a page and its
 * actions make holds here too, and a new page is reachable the day it ships. What a page doesn't
 * show the member, the tools don't either.
 */

/** The app's areas, for list_pages: where to start. A page's own subpages are linked from it. */
interface PageInfo {
	path: string;
	about: string;
	/** Shown to those with any of these rights; the page itself decides what they may do there. */
	rights?: Right[];
	feature?: Feature;
	/** Only for parents (members with children among the players). */
	parents?: true;
}

export const PAGES: PageInfo[] = [
	{ path: '/', about: 'Start page: what’s next for the member, news from the archive.' },
	{ path: '/zu-erledigen', about: 'Everything waiting for the member in one list: reports, wishes, access requests, rented music, attendance, polls, Kummerkasten.' },
	{ path: '/meine-noten', about: 'The member’s parts for the current programmes.' },
	{ path: '/kalender', about: 'Calendar: rehearsals, concerts and other dates. Organisers (termine.planen) add dates here.' },
	{ path: '/kalender/{id}', about: 'One date: details, sign-up answer and comment, who comes (anmeldungen.sehen), photo consents. Links to its subpages below.' },
	{ path: '/kalender/{id}/programm', about: 'A concert’s programme per orchestra, to edit.', rights: ['programme.bearbeiten'] },
	{ path: '/kalender/{id}/probenplan', about: 'The rehearsal plan of a concert: which pieces in which rehearsal.', rights: ['programme.bearbeiten'] },
	{ path: '/kalender/{id}/drucken', about: 'Print views of a concert’s programme; the GEMA music list.', rights: ['programme.bearbeiten'] },
	{ path: '/kalender/{id}/stimmensatz', about: 'A full set of parts for a concert, from who plays what.', rights: ['stuecke.bearbeiten'] },
	{ path: '/kalender/{id}/anwesenheit', about: 'Attendance of one rehearsal or concert, to record.', rights: ['anwesenheit.erfassen'], feature: 'attendance' },
	{ path: '/kalender/{id}/dienste', about: 'Dienste (jobs) of one date: take or leave a place; organisers set up the jobs and put people down.', feature: 'duties' },
	{ path: '/kalender/{id}/karten', about: 'A concert’s ticket sale: open it, prices, seats, orders, paid, cancel.', rights: ['karten.verwalten'], feature: 'tickets' },
	{ path: '/stuecke', about: 'The archive of pieces, searchable.' },
	{ path: '/stuecke/{id}', about: 'One piece: parts, recordings, notes, concerts; organisers edit status, plan it into programmes.' },
	{ path: '/stuecke/{id}/bearbeiten', about: 'Edit a piece’s details in the archive.', rights: ['stuecke.bearbeiten', 'archiv.bearbeiten'] },
	{ path: '/stuecke/{id}/stimmensatz', about: 'A set of parts of one piece for an orchestra.', rights: ['stuecke.bearbeiten'] },
	{ path: '/stuecke/angaben', about: 'Pieces with gaps in their details, to fill in.', rights: ['stuecke.bearbeiten'] },
	{ path: '/meldungen', about: 'Problem reports about pieces and parts: triage, hand to scanning, dismiss.', rights: ['stuecke.bearbeiten'] },
	{ path: '/fehlende-stimmen', about: 'Pieces with missing parts.', rights: ['stuecke.bearbeiten'] },
	{ path: '/namen', about: 'File and folder names in the Drive archive that break the naming rules.', rights: ['stuecke.bearbeiten'] },
	{ path: '/leihmaterial', about: 'Rented or borrowed sheet music: what is out, due dates, returned.', rights: ['stuecke.bearbeiten'], feature: 'loans' },
	{ path: '/ensembles', about: 'Choirs and orchestras concerts are given with.', rights: ['programme.bearbeiten'] },
	{ path: '/ueben', about: 'The Übebereich: drills and the member’s practice progress.', feature: 'drills' },
	{ path: '/ueben/stand', about: 'What members share from the Übebereich with conductor and teachers.', rights: ['ueben.begleiten'], feature: 'drills' },
	{ path: '/chronik', about: 'The orchestra’s history: concerts by year.', feature: 'chronicle' },
	{ path: '/chronik/saison', about: 'The season report for the annual meeting.', rights: ['mitglieder.verwalten'], feature: 'chronicle' },
	{ path: '/wuensche', about: 'Wishes for pieces and the app: add, +1; admins answer and set the status.', feature: 'wishes' },
	{ path: '/termine', about: 'Date polls meant for the member; planners create new ones.', feature: 'polls' },
	{ path: '/termine/{id}', about: 'One date poll: answer it; its planner closes it or turns it into dates.', feature: 'polls' },
	{ path: '/fahrten', about: 'Concert and rehearsal trips (Konzert-/Probenfahrten); organisers (fahrten.bearbeiten) create new ones.', feature: 'trips' },
	{ path: '/fahrten/{id}', about: 'One trip: details, the member’s (or their child’s) sign-up; for organisers who comes, its dates and settings.', feature: 'trips' },
	{ path: '/fahrten/{id}/listen', about: 'The member’s lists for a trip (diet, emergency contacts, consents), to fill in.', feature: 'trips' },
	{ path: '/fahrten/{id}/plan', about: 'The trip’s plan day by day; organisers edit it.', feature: 'trips' },
	{ path: '/fahrten/{id}/packliste', about: 'The packing list: tick off items; organisers edit it.', feature: 'trips' },
	{ path: '/fahrten/{id}/auswertung', about: 'The trip’s lists of everyone, for organisers and Betreuer·innen; CSV under /fahrten/{id}/auswertung/{liste}.csv.', feature: 'trips' },
	{ path: '/fahrten/{id}/kosten', about: 'Trip costs: fee per person, reductions, who paid.', rights: ['fahrten.bearbeiten'], feature: 'trips' },
	{ path: '/fahrten/{id}/transport', about: 'Transport: bus, cars, trains, who goes in which, big instruments.', rights: ['fahrten.bearbeiten'], feature: 'trips' },
	{ path: '/fahrten/{id}/unterkunft', about: 'Rooms: beds, who sleeps where, room wishes.', rights: ['fahrten.bearbeiten'], feature: 'trips' },
	{ path: '/leihinstrumente', about: 'The orchestra’s instruments lent to members: inventory, what is out with whom; add instruments.', rights: ['instrumente.verwalten'], feature: 'lending' },
	{ path: '/leihinstrumente/{id}', about: 'One lending instrument: edit, lend, take back, delete, its loans so far.', rights: ['instrumente.verwalten'], feature: 'lending' },
	{ path: '/dienste', about: 'Dienste across dates: open places, who did how many, templates.', rights: ['dienste.verwalten'], feature: 'duties' },
	{ path: '/fotos', about: 'The photo album: albums of concerts, rehearsals and trips.', feature: 'album' },
	{ path: '/fotos/{type}/{id}', about: 'One album (type konzert, fahrt or sonstiges): its photos and comments. Uploading photos needs the browser.', feature: 'album' },
	{ path: '/fotos/freigabe', about: 'Photos waiting for approval, and which may go on the website.', rights: ['fotos.freigeben'], feature: 'album' },
	{ path: '/fotoerlaubnis', about: 'Who may appear in photos and videos.', rights: ['anmeldungen.sehen'] },
	{ path: '/kummerkasten', about: 'Anonymous messages to the Leitung; with kummerkasten.lesen also its inbox.', feature: 'kummer' },
	{ path: '/kummerkasten/{id}', about: 'One Kummerkasten thread: read and answer.', feature: 'kummer' },
	{ path: '/eltern', about: 'The parents’ area: their children’s dates, sign-ups and notices.', feature: 'parents', parents: true },
	{ path: '/eltern/mitteilungen', about: 'Notices to parents of young players.', rights: ['eltern.informieren'], feature: 'parents' },
	{ path: '/profil', about: 'The member’s own profile: name, instruments, notifications, practice time, data. (Passwords, access links and app connections stay in the browser.)' },
	{ path: '/verwaltung', about: 'The organisers’ area: every organiser page this member may open, with open work.' },
	{ path: '/admin', about: 'Members, roles, rights, access requests and invitations.', rights: ['mitglieder.verwalten'] },
	{ path: '/einstellungen', about: 'Orchestra settings: name, look, links, which parts of the app are on, instruments.', rights: ['mitglieder.verwalten'] },
	{ path: '/einstellungen/status', about: 'Status: caches, connected Google accounts, error log, background jobs.', rights: ['mitglieder.verwalten'] },
	{ path: '/einstellungen/tabelle', about: 'The Google Sheet behind the app and its tabs.', rights: ['mitglieder.verwalten'] },
	{ path: '/einstellungen/tabelle/datenbank', about: 'Where the data lives: import to and export from the database.', rights: ['mitglieder.verwalten'] }
];

/** The areas this member may open, with the parts of the app that are on. */
export function pagesFor(access: Access): Omit<PageInfo, 'feature' | 'parents'>[] {
	return PAGES.filter((page) => (!page.feature || isOn(page.feature)) && (!page.parents || !!access.parent) && (!page.rights || page.rights.some((right) => access.rights.has(right)))).map(
		({ path, about, rights }) => ({ path, about, ...(rights ? { rights } : {}) })
	);
}

// ---------------------------------------------------------------- addresses

export class PageError extends Error {}

/** A path inside the app that an app may use: "/fahrten/abc?tab=2", never another host or a closed address. */
export function appPath(given: string, origin: string): URL {
	const path = given.trim();
	if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) throw new PageError('"path" must be a path inside the app, like /fahrten or /kalender/abc123.');
	const url = new URL(path, origin);
	if (url.origin !== origin) throw new PageError('"path" must be a path inside the app.');
	url.hash = '';
	if (url.pathname.endsWith('/__data.json') || /^\/api\/v1(\/|$)/.test(url.pathname) || !openToApps(url.pathname, url.search)) {
		throw new PageError(`Apps can’t open ${url.pathname}; signing in, passwords, access links and app connections stay with the member in the browser.`);
	}
	return url;
}

// ---------------------------------------------------------------- data

/** Values SvelteKit sends besides JSON, read back so the app gets plain JSON. */
const REVIVERS: Record<string, (value: unknown) => unknown> = {
	// A promise the page streams later: not waited for.
	Promise: () => '(still loading)'
};

/**
 * Links that are keys in themselves: a personal access link, an invitation, a password link, a
 * reminder's answer link, a calendar feed. A page shows them to the member to copy; an app gets
 * them withheld, so ending its connection ends everything it can do.
 */
const KEYS = /(?:https?:\/\/[^\s"'<>]*)?\/(?:auth\/(?:link|einladung|passwort)\/[^\s"'<>?#]+|antwort\/[^\s"'<>?#]+|kalender\/[^\s"'<>/?#]+\.ics)/g;

export const withheld = (text: string) => text.replace(KEYS, '(link withheld: the member copies it in the app)');

/** Maps, Sets, Dates and the like as JSON. A value met twice is written twice; only a cycle is cut. */
function plain(value: unknown, path = new Set<object>()): unknown {
	if (value === null || typeof value !== 'object') {
		if (typeof value === 'string') return withheld(value);
		if (typeof value === 'bigint') return value.toString();
		if (typeof value === 'number' && !Number.isFinite(value)) return null;
		return typeof value === 'function' || typeof value === 'symbol' ? undefined : value;
	}
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
	if (value instanceof URL) return value.href;
	if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return `(${value.byteLength} bytes)`;
	if (path.has(value)) return '(cycle)';
	path.add(value);
	const inner = (entry: unknown) => plain(entry, path);
	let result: unknown;
	if (value instanceof Map) result = [...value.entries()].map(([key, entry]) => [inner(key), inner(entry)]);
	else if (value instanceof Set) result = [...value].map(inner);
	else if (Array.isArray(value)) result = value.map(inner);
	else
		result = Object.fromEntries(
			Object.entries(value)
				.map(([key, entry]) => [key, inner(entry)])
				.filter(([, entry]) => entry !== undefined)
		);
	path.delete(value);
	return result;
}

/** A devalue string or flattened array as plain JSON. */
export function decode(serialized: string | unknown[]): unknown {
	try {
		const parsed = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
		return plain(unflatten(parsed, REVIVERS));
	} catch (cause) {
		// A type of the app's own that devalue doesn't know, or data that isn't devalue's at all:
		// say so rather than fail the page.
		return `(data the app can’t show here: ${cause instanceof Error ? cause.message : String(cause)})`;
	}
}

/**
 * Data an assistant can take in: long lists and texts cut, deep nesting summarised. The budget is
 * in characters of JSON, roughly; whatever was cut says so where it was.
 */
export function compact(value: unknown, budget = 60_000): { value: unknown; cut: boolean } {
	let cut = false;
	const size = (data: unknown) => JSON.stringify(data ?? null).length;
	if (size(value) <= budget) return { value, cut };
	const shrink = (data: unknown, items: number, text: number, depth: number): unknown => {
		if (typeof data === 'string' && data.length > text) {
			cut = true;
			return `${data.slice(0, text)}… (${data.length} characters)`;
		}
		if (!data || typeof data !== 'object') return data;
		if (depth <= 0) {
			cut = true;
			return Array.isArray(data) ? `(${data.length} items)` : `(object with ${Object.keys(data).length} keys)`;
		}
		if (Array.isArray(data)) {
			const kept = data.slice(0, items).map((entry) => shrink(entry, items, text, depth - 1));
			if (data.length > items) {
				cut = true;
				kept.push(`… ${data.length - items} more`);
			}
			return kept;
		}
		return Object.fromEntries(Object.entries(data).map(([key, entry]) => [key, shrink(entry, items, text, depth - 1)]));
	};
	for (const [items, text, depth] of [
		[100, 2000, 12],
		[40, 600, 8],
		[15, 300, 6],
		[5, 120, 4]
	]) {
		const smaller = shrink(value, items, text, depth);
		if (size(smaller) <= budget) return { value: smaller, cut };
	}
	return { value: '(too large to show; open a more specific page)', cut: true };
}

// ---------------------------------------------------------------- reading

type Fetch = typeof fetch;

/** Marks a request as the page tools' own: the only way an app's token opens a page (see `handle`). */
const ours = () => ({ [PAGE_TOOL_HEADER]: pageToolKey() });

export interface PageRead {
	path: string;
	url: string;
	/** The page's data from its load functions, without the app's frame (menu, settings). */
	data?: unknown;
	/** The forms on the page, for submit_form. */
	forms?: PageForm[];
	/** A file or an endpoint's answer, for a path that isn't a page. */
	content?: unknown;
	contentType?: string;
	/** Where the page sent the member instead. */
	redirect?: string;
	cut?: true;
}

const TEXT_TYPES = /^(text\/|application\/(json|xml|csv|calendar|x-ndjson))|\+json\b|\+xml\b/i;

/** What a request answered with, as a message for the assistant. */
async function refusal(response: Response, path: string): Promise<PageError> {
	if (response.status === 404) return new PageError(`Nothing at ${path}, or that part of the app is off. Use list_pages to see what there is.`);
	if (response.status === 403) return new PageError(`The member may not open ${path}.`);
	if (response.status === 401) return new PageError('The connection is no longer signed in; connect again.');
	const text = (await response.text().catch(() => '')).slice(0, 300);
	let message = text;
	try {
		const body = JSON.parse(text) as { message?: string; error_description?: string };
		message = body.message ?? body.error_description ?? text;
	} catch {
		/* plain text */
	}
	return new PageError(`${path} answered ${response.status}${message ? `: ${message}` : ''}`);
}

/** The page's own data: the load functions' output after the root layout's (which is the app's frame). */
async function pageData(fetch: Fetch, url: URL): Promise<{ data?: unknown; redirect?: string; error?: string; status?: number }> {
	const dataUrl = new URL(url);
	dataUrl.pathname = `${url.pathname.replace(/\/$/, '')}/__data.json`;
	const response = await fetch(dataUrl, { headers: { accept: 'application/json', ...ours() } });
	if (!response.headers.get('content-type')?.includes('json')) return { status: response.ok ? 404 : response.status };
	// Streamed promises follow as further lines; the page data is the first.
	const text = await response.text();
	let parsed: unknown;
	try {
		parsed = JSON.parse(text.split('\n', 1)[0]);
	} catch {
		parsed = undefined;
	}
	// Not SvelteKit's answer but handle's own refusal (401, 403, 503 as OAuth JSON): its message.
	const kind = (parsed as { type?: unknown } | undefined)?.type;
	const isData = kind === 'data' && Array.isArray((parsed as { nodes?: unknown }).nodes);
	if (!isData && kind !== 'redirect' && kind !== 'error') {
		throw await refusal(new Response(text, { status: response.ok ? 500 : response.status, headers: response.headers }), url.pathname + url.search);
	}
	const body = parsed as
		| { type: 'data'; nodes: ({ type: 'data'; data: unknown[] } | { type: 'skip' } | { type: 'error'; error?: { message?: string; status?: number } } | null)[] }
		| { type: 'redirect'; location: string }
		| { type: 'error'; error?: { message?: string; status?: number }; status?: number };
	if (body.type === 'redirect') return { redirect: body.location };
	if (body.type === 'error') return { error: body.error?.message ?? 'Error', status: body.error?.status ?? body.status ?? response.status };
	let data: Record<string, unknown> = {};
	for (const [index, node] of body.nodes.entries()) {
		if (!node || node.type === 'skip') continue;
		if (node.type === 'error') return { error: node.error?.message ?? 'Error', status: node.error?.status ?? 500 };
		// Node 0 is the root layout: menu, member, settings. whoami tells who the member is.
		if (index === 0) continue;
		const decoded = decode(node.data);
		if (decoded && typeof decoded === 'object' && !Array.isArray(decoded)) data = { ...data, ...(decoded as Record<string, unknown>) };
	}
	return { data };
}

/** The page's forms an app may send: those for passwords, access links and the like left out. */
async function pageForms(fetch: Fetch, url: URL): Promise<PageForm[]> {
	const response = await fetch(url, { headers: { accept: 'text/html', ...ours() }, redirect: 'manual' });
	if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return [];
	const open = (path: string, action: string) => openToApps(path, `?/${action}`);
	return formsOf(withheld(await response.text()), url.pathname)
		.filter((form) => form.method === 'get' || open(form.path ?? url.pathname, form.action))
		// A button's formaction is read against the page, like the browser does, not against the form's action.
		.map((form) => ({ ...form, buttons: form.buttons.filter((button) => button.action === undefined || open(button.path ?? url.pathname, button.action)) }));
}

/** Not a page but a file or an endpoint: /api/…, or a name with an extension (.csv, .ics, .json). */
const isFile = (path: string) => /^\/api\//.test(path) || /\.[a-z0-9]{2,5}$/i.test(path);

/** A file or an endpoint's answer, read as it is: text and JSON shown, other files named. */
async function readFile(fetch: Fetch, url: URL, budget: number): Promise<PageRead> {
	const path = url.pathname + url.search;
	const response = await fetch(url, { headers: ours(), redirect: 'manual' });
	if (!response.ok) throw await refusal(response, path);
	const type = response.headers.get('content-type') ?? '';
	if (!TEXT_TYPES.test(type)) return { path, url: url.href, contentType: type, content: `(${type || 'binary'} file; open ${url.href} in the browser)` };
	const text = withheld(await response.text());
	let content: unknown = text;
	if (/json/i.test(type)) {
		try {
			content = JSON.parse(text);
		} catch {
			/* as text */
		}
	}
	const shown = compact(content, budget);
	return { path, url: url.href, contentType: type.split(';')[0], content: shown.value, ...(shown.cut ? { cut: true as const } : {}) };
}

/** A page's data and forms, or for a file or endpoint (CSV, JSON, a calendar) its content. */
export async function readPage(fetch: Fetch, url: URL, { forms = false, budget = 60_000 } = {}): Promise<PageRead> {
	if (isFile(url.pathname)) return readFile(fetch, url, budget);
	const path = url.pathname + url.search;
	const page = await pageData(fetch, url);
	if (page.redirect) {
		const target = new URL(page.redirect, url);
		return { path, url: url.href, redirect: target.pathname + target.search };
	}
	if (page.error) throw new PageError(`${path}: ${page.error}${page.status ? ` (${page.status})` : ''}`);
	if (page.status) throw await refusal(new Response(null, { status: page.status }), path);
	const shown = compact(page.data, budget);
	const found = forms ? await pageForms(fetch, url) : undefined;
	return { path, url: url.href, data: shown.value, ...(found ? { forms: found.slice(0, 80) } : {}), ...(shown.cut ? { cut: true as const } : {}) };
}

// ---------------------------------------------------------------- sending

export type FieldValue = string | number | boolean | null | (string | number)[];

export interface FormResult {
	ok: boolean;
	status: number;
	/** What the action answered: a confirmation, the new item's id, ... */
	data?: unknown;
	/** Why it didn't work, as the page would show it. */
	message?: string;
	/** Where the page goes next, e.g. a new trip's page. */
	redirect?: string;
}

/** Fields as the browser would send them: a checkbox ticked is "on", a list repeats the name. */
export function formData(fields: Record<string, FieldValue>): FormData {
	const form = new FormData();
	for (const [name, value] of Object.entries(fields)) {
		if (value === null || value === false) continue;
		if (value === true) form.append(name, 'on');
		else if (Array.isArray(value)) for (const entry of value) form.append(name, String(entry));
		else form.append(name, String(value));
	}
	return form;
}

/** The message a failed action gives the page: `message`, `error` or the first text. */
function messageOf(data: unknown): string | undefined {
	if (typeof data === 'string') return data;
	if (!data || typeof data !== 'object') return undefined;
	const record = data as Record<string, unknown>;
	for (const key of ['message', 'error', 'problem']) if (typeof record[key] === 'string') return record[key] as string;
	return Object.values(record).find((entry): entry is string => typeof entry === 'string');
}

/** Sends a page's form action, as the page's own form does with JavaScript on. */
export async function submitForm(fetch: Fetch, url: URL, action: string, fields: Record<string, FieldValue>): Promise<FormResult> {
	// The page's own query stays (e.g. ?fuer=1 for a parent's child); the action is the key starting with "/".
	const query = [...url.searchParams].filter(([key]) => !key.startsWith('/')).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
	if (action) query.push(`/${encodeURIComponent(action)}`);
	const target = new URL(url);
	target.search = query.length ? `?${query.join('&')}` : '';
	if (!openToApps(target.pathname, `?/${action}`)) throw new PageError('Apps can’t do this; the member does it in the browser.');
	const response = await fetch(target, {
		method: 'POST',
		headers: { accept: 'application/json', 'x-sveltekit-action': 'true', ...ours() },
		body: formData(fields)
	});
	const text = await response.text();
	let body: { type?: string; status?: number; data?: string; location?: string; error?: { message?: string }; message?: string };
	try {
		body = JSON.parse(text);
	} catch {
		throw await refusal(new Response(text, { status: response.status, headers: response.headers }), url.pathname);
	}
	switch (body.type) {
		case 'success': {
			const data = body.data ? decode(body.data) : undefined;
			return { ok: true, status: body.status ?? 200, ...(data !== undefined && data !== null ? { data: compact(data, 20_000).value } : {}) };
		}
		case 'failure': {
			const data = body.data ? decode(body.data) : undefined;
			return { ok: false, status: body.status ?? 400, message: messageOf(data) ?? 'The page refused this.', ...(data ? { data: compact(data, 5_000).value } : {}) };
		}
		case 'redirect':
			return { ok: true, status: body.status ?? 303, redirect: body.location };
		case 'error':
			return { ok: false, status: body.status ?? response.status, message: body.error?.message ?? 'Error' };
		default:
			// Not an action's answer: the hooks refused it (no right, closed, read-only), or there's no such action.
			if (response.status === 404) throw new PageError(`No form action "${action || 'default'}" on ${url.pathname}, or that part of the app is off. read_page shows the page’s forms.`);
			return { ok: false, status: response.status, message: body.message ?? (body as { error_description?: string }).error_description ?? `Answered ${response.status}.` };
	}
}
