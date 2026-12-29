/**
 * Scores a member brings themselves, e.g. a concerto from IMSLP: kept in this browser's IndexedDB
 * and nowhere else, so they cost the orchestra no storage and nobody else sees them. Each score
 * belongs to the account that added it, so a shared device keeps them apart; signing out leaves
 * them, since there is no other copy. Three stores, so the list doesn't load the files: what a
 * score is, its PDF, and the pen marks per page.
 */
import type { Stroke } from './marks.ts';

export interface OwnScore {
	id: string;
	account: string;
	title: string;
	composer: string;
	/** "Cello", "Klavierauszug": free text. */
	part: string;
	bytes: number;
	added: number;
}

export type ScoreNames = Pick<OwnScore, 'title' | 'composer' | 'part'>;

/** Their page; one score opens at ?stueck=<id>, so the page kept offline shows them all. */
export const OWN_SCORES = '/ueben/eigene';
export const scoreHref = (id: string) => `${OWN_SCORES}?stueck=${encodeURIComponent(id)}`;

const DB = 'eigene-noten';
const STORES = ['scores', 'files', 'marks'] as const;
type Store = (typeof STORES)[number];

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB, 1);
		request.onupgradeneeded = () => {
			const db = request.result;
			db.createObjectStore('scores', { keyPath: 'id' }).createIndex('account', 'account');
			db.createObjectStore('files');
			// By [score, page].
			db.createObjectStore('marks');
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

const marksOf = (id: string) => IDBKeyRange.bound([id], [id, []]);

/** All or nothing: a full device keeps no score without its file. */
async function run<T>(stores: Store[], mode: IDBTransactionMode, work: (store: (name: Store) => IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
	const db = await open();
	try {
		return await new Promise<T>((resolve, reject) => {
			const transaction = db.transaction(stores, mode);
			const request = work((name) => transaction.objectStore(name));
			transaction.oncomplete = () => resolve(request?.result as T);
			transaction.onerror = transaction.onabort = () => reject(transaction.error);
		});
	} finally {
		db.close();
	}
}

/** The account's scores, by composer and title. */
export async function listScores(account: string): Promise<OwnScore[]> {
	const scores = await run<OwnScore[]>(['scores'], 'readonly', (store) => store('scores').index('account').getAll(account));
	const name = (score: OwnScore) => `${score.composer.split(' ').at(-1)} ${score.title} ${score.part}`;
	return scores.sort((a, b) => name(a).localeCompare(name(b), undefined, { numeric: true }));
}

/** Keeps a score with its PDF; throws when the device has no room or no storage. */
export async function addScore(account: string, names: ScoreNames, pdf: Blob): Promise<OwnScore> {
	// As bytes: Safari has lost files kept as blobs.
	const file = await pdf.arrayBuffer();
	const score: OwnScore = { ...names, id: crypto.randomUUID(), account, bytes: file.byteLength, added: Date.now() };
	await run(['scores', 'files'], 'readwrite', (store) => {
		store('scores').put(score);
		store('files').put(file, score.id);
	});
	// Asked not to be cleared when the device runs low; browsers decide on their own.
	void navigator.storage?.persist?.().catch(() => false);
	return score;
}

export async function renameScore(score: OwnScore, names: ScoreNames): Promise<void> {
	await run(['scores'], 'readwrite', (store) => store('scores').put({ ...score, ...names }));
}

/** The marks by page after the pages were put in order; `order` says which page (from 0) comes at each place. */
export function marksInOrder(marks: Record<number, Stroke[]>, order: number[]): Record<number, Stroke[]> {
	return Object.fromEntries(order.flatMap((page, place) => (marks[page + 1] ? [[place + 1, marks[page + 1]]] : [])));
}

/** Keeps a score under these names with its pages in another order; the marks move with their pages. */
export async function reorderScore(score: OwnScore, names: ScoreNames, pdf: Blob, order: number[]): Promise<void> {
	const [file, marks] = [await pdf.arrayBuffer(), marksInOrder(await readMarks(score.id), order)];
	await run([...STORES], 'readwrite', (store) => {
		store('scores').put({ ...score, ...names, bytes: file.byteLength });
		store('files').put(file, score.id);
		store('marks').delete(marksOf(score.id));
		for (const [page, strokes] of Object.entries(marks)) store('marks').put(strokes, [score.id, Number(page)]);
	});
}

export async function removeScore(id: string): Promise<void> {
	await run([...STORES], 'readwrite', (store) => {
		store('scores').delete(id);
		store('files').delete(id);
		store('marks').delete(marksOf(id));
	});
}

export async function readFile(id: string): Promise<ArrayBuffer> {
	const file = await run<ArrayBuffer | undefined>(['files'], 'readonly', (store) => store('files').get(id));
	if (!file) throw new Error('No such score on this device');
	return file;
}

/** The marks of a whole score, by page. */
export async function readMarks(id: string): Promise<Record<number, Stroke[]>> {
	const pages: Record<number, Stroke[]> = {};
	const cursor = (store: IDBObjectStore) => {
		const request = store.openCursor(marksOf(id));
		request.onsuccess = () => {
			const at = request.result;
			if (!at) return;
			pages[(at.key as [string, number])[1]] = at.value as Stroke[];
			at.continue();
		};
	};
	await run<void>(['marks'], 'readonly', (store) => cursor(store('marks')));
	return pages;
}

export async function keepMarks(id: string, page: number, strokes: Stroke[]): Promise<boolean> {
	try {
		await run(['marks'], 'readwrite', (store) => store('marks').put(strokes, [id, page]));
		return true;
	} catch (cause) {
		console.error('Keeping the marks failed:', cause);
		return false;
	}
}

/** Whether it's a PDF by its first bytes; a page saved from the web is often only named like one. */
export async function isPdf(file: Blob): Promise<boolean> {
	return new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer()).includes('%PDF-');
}

/** A title from a file's name: "IMSLP12345-PMLP00123-Dvorak_-_Cello_Concerto.pdf" → "Dvorak - Cello Concerto". */
export function titleFrom(fileName: string): string {
	return fileName
		.replace(/\.[a-z]{3,4}$/i, '')
		.replace(/^(?:IMSLP|SIBLEY|PMLP|TN-)+[\d.]*[-_ ]+/i, '')
		.replace(/^(?:PMLP)[\d.]*[-_ ]+/i, '')
		.replace(/_+/g, ' ')
		// "(1)": downloaded once more.
		.replace(/\s*\(\d+\)$/, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Files shared to the app from another one (Android's share sheet), kept by the service worker until the page takes them. */
export const SHARED = 'geteilt-v1';

export async function takeShared(): Promise<File[]> {
	if (typeof caches === 'undefined' || !(await caches.has(SHARED))) return [];
	const cache = await caches.open(SHARED);
	const files: File[] = [];
	for (const request of await cache.keys()) {
		const response = await cache.match(request);
		if (!response) continue;
		const blob = await response.blob();
		files.push(new File([blob], decodeURIComponent(new URL(request.url).searchParams.get('name') ?? ''), { type: blob.type }));
	}
	await caches.delete(SHARED);
	return files;
}
