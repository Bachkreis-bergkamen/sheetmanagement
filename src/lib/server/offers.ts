import { error, fail } from '@sveltejs/kit';
import { normalizeEmail, type User } from '#lib/access/access.ts';
import { storageBudget } from '#lib/album/album.ts';
import { config } from '#lib/config/index.ts';
import { isActiveReport } from '#lib/feedback/feedback.ts';
import * as t from '#lib/i18n/texts.ts';
import { daysBefore } from '#lib/days.ts';
import { isPdf, OFFER_KEEP_DAYS, OFFER_MAX_BYTES, OFFERS_PER_HOUR, OFFERS_WAITING, offerUrl, type Offer } from '#lib/offers/offers.ts';
import { peopleWithRight } from '#lib/reminders/reminders.ts';
import { shortDateLabel } from '#lib/repertoire/dates.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { albumStore, photoFiles, storageUse } from './album.ts';
import { MemoryPhotoFiles, type PhotoFiles } from './album-store.ts';
import { authConfig } from './auth/index.ts';
import { getStore } from './db/index.ts';
import { appEnv, isDemo } from './env.ts';
import { demoState, featureStore } from './feature-store.ts';
import { feedbackUser, formText, setReportStatus } from './feedback.ts';
import { GoogleApiError } from './google/client.ts';
import { getLibrary } from './library.ts';
import { today } from './members.ts';
import { MemoryOfferStore, SqlOfferStore, type OfferStore } from './offers-store.ts';
import { addPartFile, FolderError, partFileName, takesParts } from './piece-folder.ts';
import { notify, notifyLater } from './push/index.ts';
import { getAccessList, getFeedback } from './repertoire.ts';
import { missingPart } from './scan-wishes.ts';

/**
 * Parts members upload when the archive lacks one (/scan-wunsch), see #lib/offers/offers.ts. The
 * records live in D1, the PDFs in R2 beside the album's photos and within the same storage budget,
 * until someone who looks after the music confirms them on /meldungen: then the PDF goes into the
 * piece's folder in Drive and leaves R2. Until then only they and the sender can open it.
 */

/** Who confirms them, as for the reports they stand beside. */
const REVIEW_RIGHT = 'stuecke.bearbeiten';

interface Storage {
	store: OfferStore;
	files: PhotoFiles;
}

const demo = demoState(() => ({ store: new MemoryOfferStore(), files: new MemoryPhotoFiles() }) as Storage);
const records = featureStore((db) => new SqlOfferStore(db), () => demo().store);

/** The records and the PDFs, or null where either binding is missing: then nothing about it shows. */
function offerStorage(): Storage | null {
	if (isDemo()) return demo();
	const [store, files] = [records(), photoFiles()];
	return store && files ? { store, files } : null;
}

export const offersOn = () => !!offerStorage();

const sameOffer = (offer: Pick<Offer, 'pieceId' | 'part'>, other: { pieceId: string; part: string }) => offer.pieceId === other.pieceId && normalize(offer.part) === normalize(other.part);

/** Keeps a member's PDF for the part the address names, as the page's form does: "stueck", "instrument", "nummer", "stimmung" (for a numbered voice), "hinweis". */
export async function addOffer(locals: App.Locals, url: URL, request: Request): Promise<{ part: string }> {
	const user = feedbackUser(locals);
	if (!user) error(403, t.scanWish.signInNeeded);
	const storage = offerStorage();
	if (!storage) error(404, t.offers.problems.notHere);
	const piece = (await getLibrary()).piecesById.get(url.searchParams.get('stueck') ?? '');
	if (!piece) error(404, t.messages.noPiece);
	if (!takesParts(piece)) error(409, t.offers.problems.notHere);
	const wanted = missingPart(piece, url.searchParams.get('instrument') ?? '', url.searchParams.get('nummer'), url.searchParams.get('stimmung'));
	if (typeof wanted === 'string') error(400, wanted);
	if (!partFileName(piece, wanted.part)) error(400, t.scanWish.partNeeded);

	const email = normalizeEmail(user.email);
	const waiting = await storage.store.waiting();
	if (waiting.some((offer) => sameOffer(offer, { pieceId: piece.id, part: wanted.part }))) error(409, t.offers.problems.already(wanted.part));
	if (waiting.filter((offer) => offer.email === email).length >= OFFERS_WAITING) error(409, t.offers.problems.waiting(OFFERS_WAITING));
	if ((await getStore().hit(`offer:${email}`, 60)) > OFFERS_PER_HOUR) error(429, t.offers.problems.rate);

	const tooLarge = t.offers.problems.tooLarge(OFFER_MAX_BYTES / 1024 / 1024);
	// Refused by its announced size first, so nothing that large is read at all.
	if (Number(request.headers.get('content-length')) > OFFER_MAX_BYTES) error(413, tooLarge);
	const bytes = new Uint8Array(await request.arrayBuffer());
	if (bytes.length > OFFER_MAX_BYTES) error(413, tooLarge);
	if (!isPdf(bytes)) error(400, t.offers.problems.badFile);
	const album = await albumStore();
	const use = album ? await storageUse(album) : { stored: await storage.store.storedBytes(), budget: storageBudget(isDemo() ? undefined : appEnv().PHOTOS_MAX_GB) };
	if (use.stored + bytes.length > use.budget) error(507, t.offers.problems.full);

	const offer: Offer = {
		id: crypto.randomUUID(),
		pieceId: piece.id,
		pieceName: piece.title,
		part: wanted.part,
		email,
		comment: (url.searchParams.get('hinweis') ?? '').trim().slice(0, 1000),
		bytes: bytes.length,
		status: 'waiting',
		note: '',
		createdAt: new Date().toISOString()
	};
	// The PDF first: a record without it would be something nobody can look at.
	await storage.files.put(offer.id, 'full', bytes, 'application/pdf');
	try {
		await storage.store.add(offer);
	} catch (cause) {
		await storage.files.remove(offer.id).catch(() => {});
		throw cause;
	}
	announceNew(offer);
	return { part: offer.part };
}

function announceNew(offer: Offer) {
	notifyLater('Announcing an uploaded part', async () => {
		const auth = authConfig();
		const people = peopleWithRight(await getAccessList(), auth.mode === 'on' ? auth.bootstrapAdmins : [], REVIEW_RIGHT).filter((email) => email !== offer.email);
		await notify(people, { title: t.offers.push.newTitle, body: t.offers.push.body(offer.pieceName, offer.part).slice(0, 200), url: '/meldungen', tag: 'part-offer-new' });
	});
}

function announceDecision(offer: Offer, accepted: boolean, note: string, by: User) {
	if (offer.email === normalizeEmail(by.email)) return;
	notifyLater('Announcing what became of an uploaded part', () =>
		notify([offer.email], {
			title: accepted ? t.offers.push.acceptedTitle : t.offers.push.declinedTitle,
			body: [t.offers.push.body(offer.pieceName, offer.part), note].filter(Boolean).join(' – ').slice(0, 200),
			url: accepted ? `/stuecke/${encodeURIComponent(offer.pieceId)}` : '/scan-wunsch',
			tag: `part-offer-${offer.id}`
		})
	);
}

/** One waiting PDF, for its sender and those who decide on it; 404 for anyone else, so nobody learns which ids exist. */
async function visible(locals: App.Locals, id: string): Promise<{ storage: Storage; offer: Offer; mine: boolean }> {
	const user = feedbackUser(locals);
	const storage = offerStorage();
	const offer = user && (await storage?.store.get(id));
	const mine = !!offer && offer.email === normalizeEmail(user!.email);
	if (!storage || !offer || offer.status !== 'waiting' || !(mine || locals.access.rights.has(REVIEW_RIGHT))) error(404, t.offers.gone);
	return { storage, offer, mine };
}

export async function offerFile(locals: App.Locals, id: string): Promise<Response> {
	const { storage, offer } = await visible(locals, id);
	const file = await storage.files.get(offer.id, 'full');
	if (!file) error(404, t.messages.noFile);
	return new Response(file.body as BodyInit, {
		headers: { 'content-type': 'application/pdf', 'content-disposition': 'inline', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' }
	});
}

/** Its sender takes it back while nobody has decided on it. */
export async function withdrawOffer(locals: App.Locals, id: string): Promise<void> {
	const { storage, offer, mine } = await visible(locals, id);
	if (!mine) error(403, t.messages.noRight);
	await drop(storage, offer.id);
}

/** The PDF goes first: should that fail, the record still names it and it can be deleted again. */
async function drop({ store, files }: Storage, id: string) {
	await files.remove(id);
	await store.remove(id);
}

/** What the page shows its sender. */
export async function ownOffers(email: string) {
	const offers = (await offerStorage()?.store.by(normalizeEmail(email))) ?? [];
	return offers.slice(0, 20).map(({ id, pieceId, pieceName, part, status, note, createdAt }) => ({ id, pieceId, piece: pieceName, part, status, note, date: dateOf(createdAt) }));
}

const dateOf = (iso: string) => shortDateLabel(iso.slice(0, 10), today(), config.locale);

/** What waits for a look, oldest first; an empty list without the storage. */
export const waitingOffers = async (): Promise<Offer[]> => (await offerStorage()?.store.waiting()) ?? [];

/** The same for /meldungen, with the senders' names. */
export async function offersToReview() {
	const offers = await waitingOffers().catch((cause) => (console.error('Reading the uploaded parts failed:', cause), []));
	if (!offers.length) return [];
	const members = (await getAccessList())?.membersByEmail;
	return offers.map(({ id, pieceId, pieceName, part, comment, email, createdAt }) => ({ id, pieceId, pieceName, part, comment, by: members?.get(email)?.name || email, date: dateOf(createdAt), url: offerUrl(id) }));
}

/** "Ins Archiv übernehmen": into the piece folder, and open wishes for the part are done. Only with "stuecke.bearbeiten" (pages.ts). */
export async function acceptOffer(locals: App.Locals, request: Request, origin: string) {
	const by = feedbackUser(locals);
	const storage = offerStorage();
	const id = formText(await request.formData(), 'id', 40);
	const offer = await storage?.store.get(id);
	if (!by || !storage || !offer) return fail(404, { message: t.offers.gone });
	const piece = (await getLibrary()).piecesById.get(offer.pieceId);
	if (!piece) return fail(404, { message: t.messages.noPiece });
	// Taken before Drive is asked, so two people tapping at once don't make two files.
	if (!(await storage.store.move(id, 'waiting', 'accepted'))) return fail(404, { message: t.offers.gone });
	let name: string;
	try {
		const file = await storage.files.get(id, 'full');
		if (!file) throw new FolderError(404, t.messages.noFile);
		name = await addPartFile(piece, offer.part, new Blob([await new Response(file.body as BodyInit).arrayBuffer()], { type: 'application/pdf' }), origin);
	} catch (cause) {
		await storage.store.move(id, 'accepted', 'waiting');
		if (cause instanceof FolderError) return fail(cause.status, { message: cause.message });
		console.error('Putting an uploaded part into Drive failed:', cause);
		// A service account has no storage of its own: new files need the connected account.
		if (cause instanceof GoogleApiError && /storage quota/i.test(cause.message)) return fail(409, { message: t.pieceFolder.noQuota });
		return fail(503, { message: t.pieceFolder.failed });
	}
	// It's in the archive now; what's left to tidy up must not say otherwise.
	await storage.files.remove(id).catch((cause) => console.error('Deleting an accepted upload failed:', cause));
	await closeWishes(offer, by).catch((cause) => console.error('Closing the wishes for an uploaded part failed:', cause));
	announceDecision(offer, true, '', by);
	return { offerAccepted: name };
}

/** Whoever wished for the part hears that it's there. */
async function closeWishes(offer: Offer, by: User) {
	const wishes = ((await getFeedback())?.reports ?? []).filter((report) => report.kind === 'missing' && isActiveReport(report) && sameOffer(offer, report));
	for (const wish of wishes) await setReportStatus(wish.id, 'done', t.offers.wishNote, by);
}

export async function declineOffer(locals: App.Locals, request: Request) {
	const by = feedbackUser(locals);
	const storage = offerStorage();
	const data = await request.formData();
	const id = formText(data, 'id', 40);
	const note = formText(data, 'note', 500);
	const offer = await storage?.store.get(id);
	if (!by || !storage || !offer || !(await storage.store.move(id, 'waiting', 'declined', note))) return fail(404, { message: t.offers.gone });
	await storage.files.remove(id).catch((cause) => console.error('Deleting a declined upload failed:', cause));
	announceDecision(offer, false, note, by);
	return { offerDeclined: true };
}

/** For "Meine Daten herunterladen" and the preview before a member is deleted. */
export const offersBy = async (email: string): Promise<Offer[]> => (await records()?.by(email)) ?? [];

/** With the member go their uploads; what was confirmed is the archive's and carries no name. */
export async function forgetOffers(email: string): Promise<void> {
	const storage = offerStorage();
	for (const offer of (await storage?.store.by(email)) ?? []) await drop(storage!, offer.id);
}

/** The storage they take up, for the shared budget. */
export const offerBytes = async (): Promise<number> => (await records()?.storedBytes()) ?? 0;

export const pruneOffers = async (): Promise<void> => void (await records()?.prune(daysBefore(today(), OFFER_KEEP_DAYS)));
