import { isHttpError } from '@sveltejs/kit';
import { config, PRESET_INSTRUMENTS, useInstrumentOverrides, type InstrumentOverride, type OrchestraConfig } from '#lib/config/index.ts';
import { joinList } from '#lib/repertoire/lists.ts';
import { linkSources, planSync, type CalendarConcert, type DrivePiece, type Links } from '#lib/repertoire/link.ts';
import { buildAccessList, type AccessList, type AccessValues } from '#lib/access/access.ts';
import { buildFeedback, type Feedback, type FeedbackValues } from '#lib/feedback/feedback.ts';
import { withFlexSettings } from '#lib/music/flex-tables.ts';
import { readInstrumentGroups, type InstrumentGroups } from '#lib/music/instrument-groups.ts';
import type { PieceDetail } from '#lib/music/types.ts';
import { archiveGaps, doneFileIds, planMissingParts, scanTasks, type ScanTask } from '#lib/repertoire/missing-parts.ts';
import { buildSignups, type Signups } from '#lib/signups/signups.ts';
import { buildRehearsalPlan, type RehearsalPlan } from '#lib/rehearsals/plan.ts';
import { buildLoans, type Loans } from '#lib/loans/loans.ts';
import { buildAttendance, type Attendance } from '#lib/attendance/attendance.ts';
import { buildPieceNotes, type PieceNotes } from '#lib/notes/piece-notes.ts';
import { buildPartAssignments, type PartAssignments } from '#lib/music/part-assignments.ts';
import { buildRehearsalNotes, type RehearsalNotes } from '#lib/notes/rehearsal-notes.ts';
import { buildRepertoire, LAYOUT, readTable, REPERTOIRE_TABS, type Repertoire, type SheetValues, type Table, type TabKey } from '#lib/repertoire/sheet.ts';
import { readInstrumentOverrides, readSettings, type StoredSettings } from '#lib/settings.ts';
import { getCatalog } from './catalog.ts';
import { runInBackground, useStoredSettings } from './env.ts';
import { getSchedule } from './schedule.ts';
import { appendRecords, replaceRows } from './sheet-writes.ts';
import { isCrossRequestError } from './cross-request.ts';
import { dataState, gridOf, rememberDataState } from './data-source.ts';
import { getStore } from './db/index.ts';
import { lazyFields } from './lazy.ts';

/** D1 doesn't have the repertoire tabs yet: /einstellungen/daten adds them. */
class SheetNotSetUpError extends Error {
	constructor(readonly missingTabs: string[]) {
		super(`Missing tabs: ${missingTabs.join(', ')}`);
		this.name = 'SheetNotSetUpError';
	}
}

/** The tabs grouped as the builders take them. The repertoire tabs are required, the rest read when present. */
function rawFromGrids(grids: Partial<Record<TabKey, string[][]>>) {
	const missing = REPERTOIRE_TABS.filter((key) => !grids[key]).map((key) => LAYOUT[key].tab);
	if (missing.length) throw new SheetNotSetUpError(missing);
	const { pieces, concerts, program, ensembles, reports, wishes, missingParts, instrumentGroups, signups, rehearsals, loans, attendance, settings, instruments, pieceNotes, partAssignments, rehearsalNotes, ...access } = grids as Record<TabKey, string[][]>;
	return {
		values: { pieces, concerts, program, ensembles } as SheetValues,
		access: access as AccessValues,
		feedback: { reports, wishes } as FeedbackValues,
		missingParts: missingParts as string[][] | undefined,
		instrumentGroups: instrumentGroups as string[][] | undefined,
		signups: signups as string[][] | undefined,
		rehearsals: rehearsals as string[][] | undefined,
		loans: loans as string[][] | undefined,
		attendance: attendance as string[][] | undefined,
		settings: settings as string[][] | undefined,
		instruments: instruments as string[][] | undefined,
		pieceNotes: pieceNotes as string[][] | undefined,
		partAssignments: partAssignments as string[][] | undefined,
		rehearsalNotes: rehearsalNotes as string[][] | undefined
	};
}

/** All tabs from D1 (#186), as grids for the builders, and the version they are. */
async function readD1Sheet() {
	const { version, data } = await getStore().readAllData();
	rememberDataState({ version });
	return { version, value: rawFromGrids(Object.fromEntries(Object.entries(data).map(([key, rows]) => [key, gridOf(key as TabKey, rows ?? [])]))) };
}

export interface Sources {
	drivePieces: DrivePiece[];
	calendarConcerts: CalendarConcert[];
}

/** Drive pieces and calendar concerts as far as they load; a failing source is just empty. */
async function loadSources(): Promise<Sources & { complete: boolean; archive: PieceDetail[] | null; snapshot: object | null }> {
	const [catalog, schedule] = await Promise.all([getCatalog(), getSchedule()]);
	return {
		complete: catalog.ok && schedule.ok,
		archive: catalog.ok ? catalog.catalog.pieces : null,
		drivePieces: catalog.ok
			? catalog.catalog.pieces.map(({ id, title, composer, catalogue, folderName }) => ({ id, title, composer, catalogue, folderName }))
			: [],
		calendarConcerts: schedule.ok ? schedule.events.filter((event) => event.type === 'konzert') : [],
		snapshot: schedule.ok ? schedule.snapshot : null
	};
}

/** Links per sheet, archive and calendar snapshot: the same objects for the same sources. */
const linked = new WeakMap<Repertoire, { archive: unknown; snapshot: unknown; links: Links }>();

function linksOf(repertoire: Repertoire, sources: Awaited<ReturnType<typeof loadSources>>): Links {
	const hit = linked.get(repertoire);
	if (hit && hit.archive === sources.archive && hit.snapshot === sources.snapshot) return hit.links;
	const links = linkSources(repertoire, sources.drivePieces, sources.calendarConcerts, config.timeZone);
	linked.set(repertoire, { archive: sources.archive, snapshot: sources.snapshot, links });
	return links;
}

/**
 * Adds rows for new Drive folders and calendar concerts. Only adds, never changes or removes
 * rows. Returns whether anything was written.
 */
async function syncFromSources(repertoire: Repertoire, sources: Sources) {
	const links = linkSources(repertoire, sources.drivePieces, sources.calendarConcerts, config.timeZone);
	const plan = planSync(repertoire, links, sources.drivePieces, sources.calendarConcerts, {
		timeZone: config.timeZone,
		// A concert in the calendar is played by all orchestras together unless the data says otherwise.
		orchestra: joinList(config.orchestras) || undefined
	});
	const { pieces, concerts } = repertoire.tables;
	// One at a time: a folder or concert D1 refuses (its title is taken) stays out, the others come in.
	let added = 0;
	const add = async (key: 'pieces' | 'concerts', table: typeof pieces | typeof concerts, record: Record<string, string>) => {
		try {
			await appendRecords(key, table as never, [record]);
			added++;
		} catch (cause) {
			if (!isHttpError(cause, 409)) throw cause;
			console.warn(`Not added from Drive or the calendar: ${cause.body.message}`);
		}
	};
	for (const record of plan.pieces) await add('pieces', pieces, record);
	for (const record of plan.concerts) await add('concerts', concerts, record);
	return added > 0;
}

/**
 * Mirrors the archive's gaps into "Fehlende Stimmen": one write, only when something
 * changed. Returns whether anything was written.
 */
async function syncMissingParts(values: string[][], archive: PieceDetail[], links: Links): Promise<boolean> {
	const gaps = archiveGaps(archive, (id) => links.pieceByFolder.get(id)?.title);
	const plan = planMissingParts(values, gaps);
	if (!plan.ok || !plan.changed) return false;
	await replaceRows('missingParts', plan.body);
	return true;
}

export type RepertoireResult =
	| { ok: true; repertoire: Repertoire; links: Links; storedAt: number }
	| { ok: false; reason: 'not-set-up' | 'failed'; missingTabs?: string[] };

type RawSheet = ReturnType<typeof rawFromGrids>;

interface SheetSnapshot {
	repertoire: Repertoire;
	access: AccessList;
	feedback: Feedback;
	/** File ids ticked "erledigt" in "Fehlende Stimmen". */
	missingPartsDone: string[];
	/** Planned scans in "Fehlende Stimmen", by file id. */
	scanTasks: Map<string, ScanTask>;
	/** "Fehlende Stimmen" as it is, for the data export. */
	missingPartsTable: Table<string>;
	/** null: the tab is missing or empty, so the preset's groups apply. */
	instrumentGroups: InstrumentGroups | null;
	/** null: the "Anmeldungen" tab is missing. */
	signups: Signups | null;
	/** null: the "Proben" tab is missing. */
	rehearsals: RehearsalPlan | null;
	/** null: the "Leihmaterial" tab is missing. */
	loans: Loans | null;
	/** null: the "Anwesenheit" tab is missing. */
	attendance: Attendance | null;
	/** From "Einstellungen"; empty when the tab is missing. */
	settings: StoredSettings;
	/** From "Instrumente" (#143); empty when the tab is missing. */
	instruments: Record<string, InstrumentOverride>;
	/** From "Hinweise" (#125); empty when the tab is missing. */
	pieceNotes: PieceNotes;
	/** From "Stimmenzuteilung" (#262); empty when the tab is missing. */
	partAssignments: PartAssignments;
	/** From "Probennotizen" (#145); empty when the tab is missing. */
	rehearsalNotes: RehearsalNotes;
}

/**
 * The whole data is read again only when its version changed (#186): one small query per
 * request, so a change shows up everywhere at once.
 */
let d1Sheet: { version: number; value: RawSheet; storedAt: number } | undefined;
/**
 * The read under way, by version: several saves at once (a rehearsal evening's Meldungen, #303)
 * share one read of everything instead of each starting its own. Null: an instance's first read,
 * which doesn't ask for the version beforehand, as it comes with the data (#187).
 */
let d1Reading: { version: number | null; promise: Promise<{ version: number; value: RawSheet; storedAt: number }> } | undefined;

async function loadRawSheet(force: boolean): Promise<{ value: RawSheet; storedAt: number }> {
	const version = !force && !d1Sheet ? null : (await dataState({ force })).version;
	if (!force && d1Sheet && d1Sheet.version === version) return d1Sheet;
	const reading = d1Reading?.version === version ? d1Reading : startD1Read(version);
	try {
		return await reading.promise;
	} catch (error) {
		if (!isCrossRequestError(error)) throw error;
		// The request that began the read ended first, so it never settles: read again in this one.
		if (d1Reading === reading) d1Reading = undefined;
		return startD1Read(version).promise;
	}
}

function startD1Read(version: number | null): NonNullable<typeof d1Reading> {
	const promise = readD1Sheet().then((read) => (d1Sheet = { ...read, storedAt: Date.now() }));
	const reading = { version, promise };
	d1Reading = reading;
	promise.then(
		() => d1Reading === reading && (d1Reading = undefined),
		() => d1Reading === reading && (d1Reading = undefined)
	);
	return reading;
}

// Kept once per sheet snapshot and Worker instance, not made again on every request.
const snapshots = new WeakMap<RawSheet, SheetSnapshot>();

/**
 * Each part is built the first time a request reads it, then kept with the snapshot (#355). The
 * request hook reads only the settings and the member list, and most pages a few parts more. On a
 * fresh instance building all of them took about 12 ms of CPU on the demo data, more than the
 * free plan's 10 ms per request, and with D1 every save makes a new snapshot.
 */
function buildSnapshot(sheet: RawSheet): SheetSnapshot {
	return lazyFields<SheetSnapshot>({
		repertoire: () => buildRepertoire(sheet.values),
		access: () => buildAccessList(sheet.access),
		feedback: () => buildFeedback(sheet.feedback),
		missingPartsDone: () => doneFileIds(sheet.missingParts ?? []),
		scanTasks: () => scanTasks(sheet.missingParts ?? []),
		missingPartsTable: () => readTable(sheet.missingParts ?? [], LAYOUT.missingParts.columns),
		instrumentGroups: () =>
			readInstrumentGroups(
				sheet.instrumentGroups,
				config.instruments.map((instrument) => instrument.name)
			),
		signups: () => (sheet.signups ? buildSignups(sheet.signups) : null),
		rehearsals: () => (sheet.rehearsals ? buildRehearsalPlan(sheet.rehearsals) : null),
		loans: () => (sheet.loans ? buildLoans(sheet.loans) : null),
		attendance: () => (sheet.attendance ? buildAttendance(sheet.attendance) : null),
		settings: () => readSettings(readTable(sheet.settings ?? [], LAYOUT.settings.columns).rows),
		instruments: () =>
			readInstrumentOverrides(
				readTable(sheet.instruments ?? [], LAYOUT.instruments.columns).rows,
				PRESET_INSTRUMENTS.map((instrument) => instrument.name)
			),
		pieceNotes: () => buildPieceNotes(sheet.pieceNotes ?? []),
		partAssignments: () => buildPartAssignments(sheet.partAssignments ?? []),
		rehearsalNotes: () => buildRehearsalNotes(sheet.rehearsalNotes ?? [])
	});
}

async function loadSheet(force: boolean): Promise<{ value: SheetSnapshot; sheet: RawSheet; storedAt: number }> {
	const { value: sheet, storedAt } = await loadRawSheet(force);
	let snapshot = snapshots.get(sheet);
	if (!snapshot) {
		snapshot = buildSnapshot(sheet);
		snapshots.set(sheet, snapshot);
	}
	return { value: snapshot, sheet, storedAt };
}

/** Adding new pieces and concerts runs this often at most, per Worker instance. */
const SYNC_INTERVAL_MS = 5 * 60 * 1000;
/** After a failed write, wait longer. */
const SYNC_BACKOFF_MS = 30 * 60 * 1000;
let nextSync = 0;

/**
 * Adds new Drive folders and calendar concerts to D1 and mirrors the archive's
 * gaps into "Fehlende Stimmen". Runs after the response, so no page waits for writes.
 */
function syncInBackground() {
	if (Date.now() < nextSync) return;
	nextSync = Date.now() + SYNC_INTERVAL_MS;
	const sync = async () => {
		// Syncing needs both sources, otherwise rows D1 already has look new.
		const sources = await loadSources();
		if (!sources.complete) return;
		// A fresh read: in a cached copy, rows added meanwhile would look missing and be added twice.
		const {
			value: { repertoire },
			sheet: { missingParts }
		} = await loadSheet(true);
		let wrote = await syncFromSources(repertoire, sources);
		// Without the archive every row would look gone, so it waits for Drive.
		if (missingParts && sources.archive) {
			const links = linkSources(repertoire, sources.drivePieces, sources.calendarConcerts, config.timeZone);
			wrote = (await syncMissingParts(missingParts, sources.archive, links)) || wrote;
		}
		if (wrote) await loadRawSheet(true);
	};
	runInBackground(
		sync().catch((error) => {
			nextSync = Date.now() + SYNC_BACKOFF_MS;
			console.error('Adding pieces and concerts from Drive and the calendar failed:', error);
		})
	);
}

export async function getRepertoire({ force = false } = {}): Promise<RepertoireResult> {
	try {
		const [{ value, storedAt }, sources] = await Promise.all([loadSheet(force), loadSources()]);
		syncInBackground();
		const links = linksOf(value.repertoire, sources);
		return { ok: true, repertoire: value.repertoire, links, storedAt };
	} catch (error) {
		if (error instanceof SheetNotSetUpError) return { ok: false, reason: 'not-set-up', missingTabs: error.missingTabs };
		console.error('Loading the Repertoire sheet failed:', error);
		return { ok: false, reason: 'failed' };
	}
}

/** Members, groups, rights and access requests; null when the sheet can't be read. */
export async function getAccessList({ force = false } = {}): Promise<AccessList | null> {
	return (await readAccessList({ force })).list;
}

/** Like getAccessList, but tells a sheet that isn't set up apart from one that failed to load. */
export async function readAccessList({ force = false } = {}): Promise<{ list: AccessList | null; failed: boolean }> {
	try {
		return { list: (await loadSheet(force)).value.access, failed: false };
	} catch (error) {
		if (error instanceof SheetNotSetUpError) return { list: null, failed: false };
		console.error('Loading the member list failed:', error);
		return { list: null, failed: true };
	}
}

type Snapshot = Awaited<ReturnType<typeof loadSheet>>['value'];

/**
 * One part of the sheet snapshot, or `fallback()` when the sheet can't be read (#352). getLibrary already
 * logs why the sheet failed; `logAs` logs it here too, except when the sheet isn't configured or set up.
 */
async function fromSheet<T>(pick: (sheet: Snapshot) => T, fallback: () => T, { force = false, logAs = '' } = {}): Promise<T> {
	try {
		return pick((await loadSheet(force)).value);
	} catch (error) {
		if (logAs && !(error instanceof SheetNotSetUpError)) console.error(logAs, error);
		return fallback();
	}
}

/** The groups from "Instrumentgruppen"; null when the tab is missing, empty or unreadable. */
export const getInstrumentGroups = ({ force = false } = {}): Promise<InstrumentGroups | null> =>
	fromSheet((sheet) => sheet.instrumentGroups, () => null, { force });

/** The config with the orchestra's own instrument groups and its table of numbered voices, if it has any. */
export async function getMusicConfig(): Promise<OrchestraConfig> {
	const [groups, flex] = await Promise.all([getInstrumentGroups(), fromSheet((sheet) => sheet.settings.flex ?? {}, () => ({}))]);
	return withFlexSettings(groups ? { ...config, sharedParts: groups.sharedParts } : config, flex);
}

/** File ids ticked "erledigt" in "Fehlende Stimmen"; empty when the sheet can't be read. */
export const getMissingPartsDone = (): Promise<Set<string>> => fromSheet((sheet) => new Set(sheet.missingPartsDone), () => new Set());

/** Planned scans by file id; empty when the sheet can't be read. */
export const getScanTasks = (): Promise<Map<string, ScanTask>> => fromSheet((sheet) => sheet.scanTasks, () => new Map());

/** "Fehlende Stimmen" row by row; null when the sheet can't be read. */
export const getMissingPartsTable = (): Promise<Table<string> | null> => fromSheet((sheet) => sheet.missingPartsTable, () => null);

/** Problem reports and wishes; null when the sheet can't be read. */
export const getFeedback = ({ force = false } = {}): Promise<Feedback | null> =>
	fromSheet((sheet) => sheet.feedback, () => null, { force, logAs: 'Loading reports and wishes failed:' });

/** Sign-ups for rehearsals and concerts; null when the tab is missing or the sheet can't be read. */
export const getSignups = ({ force = false } = {}): Promise<Signups | null> => fromSheet((sheet) => sheet.signups, () => null, { force });

/** The rehearsal plan; null when the tab is missing or the sheet can't be read. */
export const getRehearsalPlan = ({ force = false } = {}): Promise<RehearsalPlan | null> =>
	fromSheet((sheet) => sheet.rehearsals, () => null, { force });

/** Rented and borrowed music; null when the tab is missing or the sheet can't be read. */
export const getLoans = ({ force = false } = {}): Promise<Loans | null> => fromSheet((sheet) => sheet.loans, () => null, { force });

/** Who came to which rehearsal; null when the tab is missing or the sheet can't be read. */
export const getAttendance = ({ force = false } = {}): Promise<Attendance | null> => fromSheet((sheet) => sheet.attendance, () => null, { force });

/** Who plays which part instead of their own (#262); empty when the tab is missing or the sheet can't be read. */
export const getPartAssignments = ({ force = false } = {}): Promise<PartAssignments> =>
	fromSheet((sheet) => sheet.partAssignments, () => buildPartAssignments([]), { force });

/** Notes on pieces (#125); empty when the tab is missing or the sheet can't be read. */
export const getPieceNotes = ({ force = false } = {}): Promise<PieceNotes> =>
	fromSheet((sheet) => sheet.pieceNotes, () => buildPieceNotes([]), { force });

/** Notes after rehearsals (#145); empty when the tab is missing or the sheet can't be read. */
export const getRehearsalNotes = ({ force = false } = {}): Promise<RehearsalNotes> =>
	fromSheet((sheet) => sheet.rehearsalNotes, () => buildRehearsalNotes([]), { force });

/**
 * Brings the settings from "Einstellungen" and "Instrumente" up to date for this request (#75, #134); the hook
 * runs it first, so colours and features are known everywhere. Without the sheet nothing changes.
 */
export async function refreshStoredSettings(): Promise<void> {
	try {
		const { settings, instruments } = (await loadSheet(false)).value;
		useStoredSettings(settings);
		useInstrumentOverrides(instruments);
	} catch {
		// Not set up or failing: the variables and the preset apply.
	}
}
