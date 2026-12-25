import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { storageBudget } from '#lib/album/album.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { audioType, byteRange, TAKE_MAX_BYTES, takeLabel, takeSeconds, TAKES_PER_MEMBER, TAKES_PER_PART, type ShownTake, type Take } from '#lib/practice/takes.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import { albumStore, photoFiles, storageUse } from './album.ts';
import { MemoryPhotoFiles, type PhotoFiles } from './album-store.ts';
import { getCatalog } from './catalog.ts';
import type { D1 } from './db/sql.ts';
import { getStore } from './db/index.ts';
import { DEMO_DESK_PARTNER } from './demo/data.ts';
import { appEnv, isDemo } from './env.ts';
import { perDatabase } from './polls-store.ts';
import { archivePart, ownPart } from './practice.ts';
import { getAccessList, getMusicConfig } from './repertoire.ts';
import { MemoryTakeStore, SqlTakeStore, type TakeStore } from './takes-store.ts';

/**
 * Practice recordings from the section (#666), see #lib/practice/takes.ts: heard by those who play
 * the part, and by those who look after the archive, who may also take one away. The records live
 * in D1, the sound in R2 beside the album's photos and within the same storage budget.
 */

const CARETAKER = 'stuecke.bearbeiten';
/** Recordings per member and hour. */
const PER_HOUR = 20;

interface Storage {
	store: TakeStore;
	files: PhotoFiles;
}

let demo: Promise<{ store: MemoryTakeStore; files: MemoryPhotoFiles }> | null = null;
const sql = perDatabase((db) => new SqlTakeStore(db));

/** The records and the sound, or null where either binding is missing: then nothing about it shows. */
export async function takeStorage(): Promise<Storage | null> {
	if (isDemo()) return (demo ??= demoTakes());
	const db = (env as { DB?: D1 }).DB;
	const files = photoFiles();
	return db && files ? { store: sql(db), files } : null;
}

export function resetDemoTakes() {
	demo = null;
}

interface Listener {
	email: string;
	/** Looks after the archive: hears every part's recordings and may delete them. */
	caretaker: boolean;
}

function listener(locals: App.Locals): Listener {
	const user = locals.access.user;
	if (locals.auth !== 'on' || !user || !locals.access.member || locals.access.parent?.only) error(403, t.messages.signInFirst);
	return { email: normalizeEmail(user.email), caretaker: locals.access.rights.has(CARETAKER) };
}

/** Whether this person plays the part, or looks after the archive it's in. */
async function hears({ email, caretaker }: Listener, file: string): Promise<{ hears: boolean; plays: boolean }> {
	const [catalog, access, music] = await Promise.all([getCatalog(), getAccessList(), getMusicConfig()]);
	if (!catalog.ok) error(503, t.messages.archiveUnavailable);
	const member = access?.membersByEmail.get(email);
	const plays = !!member && !!ownPart(catalog.catalog, member.instrument ?? '', music, file);
	return { plays, hears: plays || (caretaker && !!archivePart(catalog.catalog, file)) };
}

const shown = (take: Take, by: string, me: Listener): ShownTake => ({
	id: take.id,
	label: take.label,
	seconds: take.seconds,
	day: eventDay({ start: take.createdAt, allDay: false }, config.timeZone),
	by,
	mine: take.email === me.email,
	removable: take.email === me.email || me.caretaker
});

/** For the practice viewer: the part's recordings, and whether this member can add one; null where there are none to show. */
export async function takesFor(locals: App.Locals, file: string, plays: boolean): Promise<{ takes: ShownTake[]; canRecord: boolean } | null> {
	try {
		const storage = await takeStorage();
		if (!storage) return null;
		const me = listener(locals);
		if (!plays && !me.caretaker) return null;
		const [takes, access] = await Promise.all([storage.store.of(file), getAccessList()]);
		return {
			canRecord: plays,
			// Only of people who are still members; the name is the one in the members' list.
			takes: takes.flatMap((take) => {
				const player = access?.membersByEmail.get(take.email);
				return player ? [shown(take, player.name || t.practice.share.someone, me)] : [];
			})
		};
	} catch (cause) {
		console.error('Reading the practice recordings failed:', cause);
		return null;
	}
}

/** Keeps a recording: "datei" (the part), "stelle", "sekunden" and the sound as "ton". */
export async function addTake(locals: App.Locals, data: FormData): Promise<ShownTake> {
	const me = listener(locals);
	const storage = await takeStorage();
	if (!storage) error(404, t.messages.noFile);
	const file = String(data.get('datei') ?? '');
	const sound = data.get('ton');
	const label = takeLabel(data.get('stelle'));
	const seconds = takeSeconds(data.get('sekunden'));
	if (!label) error(400, t.takes.problems.label);
	if (!(sound instanceof File) || !seconds || !sound.size) error(400, t.takes.problems.sound);
	if (sound.size > TAKE_MAX_BYTES) error(413, t.takes.problems.tooLong);
	const bytes = new Uint8Array(await sound.arrayBuffer());
	const type = audioType(bytes);
	if (!type) error(400, t.takes.problems.sound);
	if (!(await hears(me, file)).plays) error(404, t.messages.noFile);

	const mine = await storage.store.by(me.email);
	if (mine.filter((take) => take.file === file).length >= TAKES_PER_PART) error(409, t.takes.problems.perPart(TAKES_PER_PART));
	if (mine.length >= TAKES_PER_MEMBER) error(409, t.takes.problems.perMember(TAKES_PER_MEMBER));
	if ((await getStore().hit(`take:${me.email}`, 60)) > PER_HOUR) error(429, t.takes.problems.rate);
	const album = await albumStore();
	const use = album ? await storageUse(album) : { stored: await storage.store.storedBytes(), budget: storageBudget(isDemo() ? undefined : appEnv().PHOTOS_MAX_GB) };
	if (use.stored + bytes.length > use.budget) error(507, t.takes.problems.full);

	const take: Take = { id: crypto.randomUUID(), file, email: me.email, label, type, bytes: bytes.length, seconds, createdAt: new Date().toISOString() };
	// The sound first: a record without it would show a player that stays silent.
	await storage.files.put(take.id, 'full', bytes, type);
	try {
		await storage.store.add(take);
	} catch (cause) {
		await storage.files.remove(take.id).catch(() => {});
		throw cause;
	}
	const name = (await getAccessList())?.membersByEmail.get(me.email)?.name;
	return shown(take, name || t.practice.share.someone, me);
}

/** The recording this person may hear; 404 for any other, so nobody learns which ids exist. */
async function audible(locals: App.Locals, id: string): Promise<{ storage: Storage; take: Take; me: Listener }> {
	const me = listener(locals);
	const storage = await takeStorage();
	const take = await storage?.store.get(id);
	if (!storage || !take || (take.email !== me.email && !(await hears(me, take.file)).hears)) error(404, t.messages.noFile);
	return { storage, take, me };
}

/** The sound, in the stretches a player asks for: iPhones play nothing without. */
export async function playTake(locals: App.Locals, id: string, range: string | null): Promise<Response> {
	const { storage, take } = await audible(locals, id);
	const file = await storage.files.get(take.id, 'full');
	if (!file) error(404, t.messages.noFile);
	const bytes = new Uint8Array(await new Response(file.body as BodyInit).arrayBuffer());
	const part = byteRange(range, bytes.length);
	const headers: Record<string, string> = {
		'content-type': take.type,
		'accept-ranges': 'bytes',
		'cache-control': 'private, max-age=86400',
		'content-security-policy': "default-src 'none'; sandbox",
		'cross-origin-resource-policy': 'same-origin'
	};
	if (part === 'outside') return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${bytes.length}` } });
	if (!part) return new Response(bytes, { headers: { ...headers, 'content-length': String(bytes.length) } });
	const slice = bytes.slice(part.from, part.to + 1);
	return new Response(slice, { status: 206, headers: { ...headers, 'content-length': String(slice.length), 'content-range': `bytes ${part.from}-${part.to}/${bytes.length}` } });
}

/** The sound goes first: should that fail, the recording is still listed and can be deleted again. */
async function drop({ store, files }: Storage, id: string) {
	await files.remove(id);
	await store.remove(id);
}

export async function removeTake(locals: App.Locals, id: string): Promise<void> {
	const { storage, take, me } = await audible(locals, id);
	if (take.email !== me.email && !me.caretaker) error(403, t.takes.problems.notYours);
	await drop(storage, take.id);
}

/** All of one member's recordings, for "Meine Daten herunterladen" and the preview before a member is deleted. */
export const takesBy = async (email: string): Promise<Take[]> => (await (await takeStorage())?.store.by(email)) ?? [];

/** With the member their recordings go, sound and all. */
export async function forgetTakes(email: string): Promise<void> {
	const storage = await takeStorage();
	for (const take of (await storage?.store.by(email)) ?? []) await drop(storage!, take.id);
}

/** The storage they take up, for the shared budget. */
export const takeBytes = async (): Promise<number> => (await (await takeStorage())?.store.storedBytes()) ?? 0;

/** A few plucked notes as a WAV file, for the demo. */
function demoSound(notes: number[], each = 0.5): Uint8Array {
	const rate = 11_025;
	const samples = Math.round(notes.length * each * rate);
	const bytes = new Uint8Array(44 + samples * 2);
	const view = new DataView(bytes.buffer);
	const text = (at: number, value: string) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
	text(0, 'RIFF');
	view.setUint32(4, 36 + samples * 2, true);
	text(8, 'WAVEfmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, rate, true);
	view.setUint32(28, rate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	text(36, 'data');
	view.setUint32(40, samples * 2, true);
	for (let i = 0; i < samples; i++) {
		const at = i / rate;
		const since = at % each;
		const hertz = notes[Math.floor(at / each)];
		view.setInt16(44 + i * 2, Math.sin(2 * Math.PI * hertz * since) * Math.exp(-4 * since) * 12_000, true);
	}
	return bytes;
}

/** The demo member's desk partner has played a passage of the Egmont part. */
async function demoTakes() {
	const store = new MemoryTakeStore();
	const files = new MemoryPhotoFiles();
	const bytes = demoSound([294, 330, 349, 392, 440, 392, 349, 330, 294, 294]);
	const take: Take = { id: 'demo-einspielung', file: 'demo-egmont-9', email: DEMO_DESK_PARTNER.email, label: 'Takt 28 bis 36, langsam', type: 'audio/wav', bytes: bytes.length, seconds: 5, createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString() };
	await files.put(take.id, 'full', bytes, take.type);
	await store.add(take);
	return { store, files };
}
