import type { Offer, OfferStatus } from '#lib/offers/offers.ts';
import type { D1 } from './db/sql.ts';
import { SqlTables } from './db/tables.ts';

/**
 * The records of the parts members uploaded, in D1 with plain SQL on a deployment, in memory for
 * the demo and tests; both behave the same. The PDFs are in R2 with the photos, under the id.
 */
export interface OfferStore {
	/** What waits for someone to look at it, oldest first. */
	waiting(): Promise<Offer[]>;
	waitingCount(): Promise<number>;
	/** Everything one member uploaded, newest first. */
	by(email: string): Promise<Offer[]>;
	get(id: string): Promise<Offer | null>;
	add(offer: Offer): Promise<void>;
	/** From one status to another; false when it no longer had the first, so two people can't both decide. */
	move(id: string, from: OfferStatus, to: OfferStatus, note?: string): Promise<boolean>;
	remove(id: string): Promise<void>;
	/** Records of decided ones from before `day` ("2026-06-30"). */
	prune(day: string): Promise<void>;
	/** The PDFs still kept, in bytes, against the storage budget: only waiting ones have theirs. */
	storedBytes(): Promise<number>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS part_offers (
		id TEXT PRIMARY KEY,
		piece_id TEXT NOT NULL,
		piece_name TEXT NOT NULL,
		part TEXT NOT NULL,
		email TEXT NOT NULL,
		comment TEXT NOT NULL,
		bytes INTEGER NOT NULL,
		status TEXT NOT NULL,
		note TEXT NOT NULL,
		created_at TEXT NOT NULL
	)`,
	'CREATE INDEX IF NOT EXISTS part_offers_status ON part_offers (status)',
	'CREATE INDEX IF NOT EXISTS part_offers_email ON part_offers (email)'
];

const SELECT = 'SELECT id, piece_id AS pieceId, piece_name AS pieceName, part, email, comment, bytes, status, note, created_at AS createdAt FROM part_offers';

export class SqlOfferStore extends SqlTables implements OfferStore {
	constructor(db: D1) {
		super(db, SCHEMA);
	}

	waiting() {
		return this.rows<Offer>(`${SELECT} WHERE status = 'waiting' ORDER BY created_at, rowid`);
	}

	async waitingCount() {
		return (await this.row<{ n: number }>("SELECT COUNT(*) AS n FROM part_offers WHERE status = 'waiting'"))?.n ?? 0;
	}

	by(email: string) {
		return this.rows<Offer>(`${SELECT} WHERE email = ? ORDER BY created_at DESC, rowid DESC`, email);
	}

	get(id: string) {
		return this.row<Offer>(`${SELECT} WHERE id = ?`, id);
	}

	async add({ id, pieceId, pieceName, part, email, comment, bytes, status, note, createdAt }: Offer) {
		await this.run(
			'INSERT INTO part_offers (id, piece_id, piece_name, part, email, comment, bytes, status, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
			id, pieceId, pieceName, part, email, comment, bytes, status, note, createdAt
		);
	}

	async move(id: string, from: OfferStatus, to: OfferStatus, note = '') {
		return !!(await this.row('UPDATE part_offers SET status = ?, note = ? WHERE id = ? AND status = ? RETURNING id', to, note, id, from));
	}

	async remove(id: string) {
		await this.run('DELETE FROM part_offers WHERE id = ?', id);
	}

	async prune(day: string) {
		await this.run("DELETE FROM part_offers WHERE status <> 'waiting' AND created_at < ?", day);
	}

	async storedBytes() {
		return (await this.row<{ n: number }>("SELECT COALESCE(SUM(bytes), 0) AS n FROM part_offers WHERE status = 'waiting'"))?.n ?? 0;
	}
}

export class MemoryOfferStore implements OfferStore {
	/** Oldest first. */
	private offers: Offer[] = [];

	async waiting() {
		return this.offers.filter((offer) => offer.status === 'waiting').map((offer) => ({ ...offer }));
	}

	async waitingCount() {
		return (await this.waiting()).length;
	}

	async by(email: string) {
		return this.offers.filter((offer) => offer.email === email).map((offer) => ({ ...offer })).reverse();
	}

	async get(id: string) {
		const offer = this.offers.find((each) => each.id === id);
		return offer ? { ...offer } : null;
	}

	async add(offer: Offer) {
		this.offers = [...this.offers, { ...offer }].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
	}

	async move(id: string, from: OfferStatus, to: OfferStatus, note = '') {
		const offer = this.offers.find((each) => each.id === id && each.status === from);
		if (offer) Object.assign(offer, { status: to, note });
		return !!offer;
	}

	async remove(id: string) {
		this.offers = this.offers.filter((offer) => offer.id !== id);
	}

	async prune(day: string) {
		this.offers = this.offers.filter((offer) => offer.status === 'waiting' || offer.createdAt >= day);
	}

	async storedBytes() {
		return (await this.waiting()).reduce((sum, offer) => sum + offer.bytes, 0);
	}
}
