import type { InstrumentLoan, LendInstrument, LoanWish, NewInstrumentLoan, NewLendInstrument } from '#lib/lending/lending.ts';
import type { InstrumentPhoto, NewInstrumentPhoto } from '#lib/lending/photos.ts';
import type { NewServiceEntry, ServiceEntry } from '#lib/lending/service.ts';
import type { D1 } from './db/sql.ts';
import { tablesOnce } from './db/tables.ts';

/**
 * Where the instruments the orchestra lends out are kept (#296): in D1 with plain SQL on a
 * deployment, in memory for the demo and tests; both behave the same, and the tests run the
 * SQL against SQLite.
 */
export interface LendingStore {
	/** Every instrument, retired ones too. */
	instruments(): Promise<LendInstrument[]>;
	instrument(id: string): Promise<LendInstrument | null>;
	addInstrument(instrument: NewLendInstrument, now?: string): Promise<LendInstrument>;
	updateInstrument(id: string, instrument: NewLendInstrument): Promise<void>;
	/** Only one that was never lent out, repaired nor photographed; the others are retired, so their history stays. */
	removeInstrument(id: string): Promise<boolean>;

	/** Every loan, the latest handover first. */
	loans(): Promise<InstrumentLoan[]>;
	/** One person's loans, the latest handover first. */
	loansOf(email: string): Promise<InstrumentLoan[]>;
	/** Lends it out, unless it's already out or not available; null then. */
	lend(loan: NewInstrumentLoan, now?: string): Promise<InstrumentLoan | null>;
	/** Another return date for an open loan, or none; false when it's back already. Answers the borrower's wish, if there is one. */
	setDue(loanId: string, due: string | undefined): Promise<boolean>;
	/** The borrower's wish to keep it longer (#549), instead of an earlier one; false unless it's their open loan. */
	setWish(loanId: string, email: string, wish: LoanWish): Promise<boolean>;
	/** Declines the wish the keeper saw, by its date; false when it's another by now or gone. */
	declineWish(loanId: string, declined: { due: string; note?: string }): Promise<boolean>;
	/** The borrower confirms they have it (once); false unless it's their open loan. */
	confirm(loanId: string, email: string, day: string): Promise<boolean>;
	/** Marks an open loan returned; false when it was returned already. */
	giveBack(loanId: string, returned: string, returnNote?: string): Promise<boolean>;

	/** Repairs and checks of one instrument, the latest first. */
	services(instrumentId: string): Promise<ServiceEntry[]>;
	/** Adds an entry; `next` also sets when the instrument's next check is due. A check without it settles the one that was due. */
	addService(entry: NewServiceEntry, next?: string, now?: string): Promise<ServiceEntry>;
	removeService(id: string, instrumentId: string): Promise<void>;

	/** Photos of one instrument, the latest first. */
	photos(instrumentId: string): Promise<InstrumentPhoto[]>;
	photo(id: string): Promise<InstrumentPhoto | null>;
	addPhoto(photo: NewInstrumentPhoto, now?: string): Promise<InstrumentPhoto>;
	removePhoto(id: string): Promise<void>;
	/** All their images together, for the storage budget (#408). */
	photoBytes(): Promise<number>;

	/** How many loans carry this address; for "Mitglied löschen" (#158). */
	countBy(email: string): Promise<number>;
	/** The loans stay, as the instrument's history, under a pseudonym. */
	forget(email: string, stand: { email: string; name: string }): Promise<void>;
}

export const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS lending_instruments (
		id TEXT PRIMARY KEY,
		kind TEXT NOT NULL,
		status TEXT NOT NULL,
		data TEXT NOT NULL,
		created_at TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS lending_loans (
		id TEXT PRIMARY KEY,
		instrument_id TEXT NOT NULL,
		email TEXT NOT NULL,
		name TEXT NOT NULL,
		from_day TEXT NOT NULL,
		due_day TEXT,
		returned_day TEXT,
		data TEXT NOT NULL,
		created_at TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS lending_services (
		id TEXT PRIMARY KEY,
		instrument_id TEXT NOT NULL,
		day TEXT NOT NULL,
		data TEXT NOT NULL,
		created_at TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS lending_photos (
		id TEXT PRIMARY KEY,
		instrument_id TEXT NOT NULL,
		day TEXT NOT NULL,
		bytes INTEGER NOT NULL DEFAULT 0,
		data TEXT NOT NULL,
		created_at TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS lending_photos_instrument ON lending_photos (instrument_id)`,
	`CREATE INDEX IF NOT EXISTS lending_services_instrument ON lending_services (instrument_id)`,
	`CREATE INDEX IF NOT EXISTS lending_loans_instrument ON lending_loans (instrument_id)`,
	`CREATE INDEX IF NOT EXISTS lending_loans_email ON lending_loans (email)`
];

interface InstrumentRow {
	id: string;
	kind: string;
	status: string;
	data: string;
	created_at: string;
}

interface LoanRow {
	id: string;
	instrument_id: string;
	email: string;
	name: string;
	from_day: string;
	due_day: string | null;
	returned_day: string | null;
	data: string;
	created_at: string;
}

/** What isn't a column of its own goes into `data`. */
type InstrumentData = Omit<NewLendInstrument, 'kind' | 'status'>;
type LoanData = Pick<InstrumentLoan, 'handover' | 'returnNote' | 'by' | 'wish' | 'declined' | 'confirmed'>;
type ServiceData = Pick<ServiceEntry, 'kind' | 'what' | 'workshop' | 'cents' | 'by'>;

const serviceData = ({ kind, what, workshop, cents, by }: NewServiceEntry): ServiceData => ({ kind, what, ...(workshop ? { workshop } : {}), ...(cents !== undefined ? { cents } : {}), by });

interface PhotoRow {
	id: string;
	instrument_id: string;
	day: string;
	bytes: number;
	data: string;
	created_at: string;
}

type PhotoData = Pick<InstrumentPhoto, 'note' | 'width' | 'height' | 'by'>;

const toPhoto = (row: PhotoRow): InstrumentPhoto => ({ id: row.id, instrumentId: row.instrument_id, day: row.day, bytes: row.bytes, ...(JSON.parse(row.data) as PhotoData), createdAt: row.created_at });

const toInstrument = (row: InstrumentRow): LendInstrument => ({
	id: row.id,
	kind: row.kind,
	...(JSON.parse(row.data) as InstrumentData),
	status: row.status as LendInstrument['status'],
	createdAt: row.created_at
});

const toLoan = (row: LoanRow): InstrumentLoan => ({
	id: row.id,
	instrumentId: row.instrument_id,
	email: row.email,
	name: row.name,
	from: row.from_day,
	...(row.due_day ? { due: row.due_day } : {}),
	...(row.returned_day ? { returned: row.returned_day } : {}),
	...(JSON.parse(row.data) as LoanData),
	createdAt: row.created_at
});

const instrumentData = ({ kind: _, status: __, ...rest }: NewLendInstrument): InstrumentData => rest;
const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);
const LATEST = 'ORDER BY from_day DESC, created_at DESC';

export class SqlLendingStore implements LendingStore {
	private readonly ready: () => Promise<void>;

	constructor(private readonly db: D1) {
		this.ready = tablesOnce(db, SCHEMA);
	}

	async instruments(): Promise<LendInstrument[]> {
		await this.ready();
		const { results } = await this.db.prepare('SELECT * FROM lending_instruments ORDER BY kind, created_at').all<InstrumentRow>();
		return results.map(toInstrument);
	}

	async instrument(id: string): Promise<LendInstrument | null> {
		await this.ready();
		const row = await this.db.prepare('SELECT * FROM lending_instruments WHERE id = ?').bind(id).first<InstrumentRow>();
		return row ? toInstrument(row) : null;
	}

	async addInstrument(instrument: NewLendInstrument, now = new Date().toISOString()): Promise<LendInstrument> {
		await this.ready();
		const id = newId();
		await this.db
			.prepare('INSERT INTO lending_instruments (id, kind, status, data, created_at) VALUES (?, ?, ?, ?, ?)')
			.bind(id, instrument.kind, instrument.status, JSON.stringify(instrumentData(instrument)), now)
			.run();
		return { ...instrument, id, createdAt: now };
	}

	async updateInstrument(id: string, instrument: NewLendInstrument): Promise<void> {
		await this.ready();
		await this.db
			.prepare('UPDATE lending_instruments SET kind = ?, status = ?, data = ? WHERE id = ?')
			.bind(instrument.kind, instrument.status, JSON.stringify(instrumentData(instrument)), id)
			.run();
	}

	async removeInstrument(id: string): Promise<boolean> {
		await this.ready();
		await this.db.prepare('DELETE FROM lending_instruments WHERE id = ? AND NOT EXISTS (SELECT 1 FROM lending_loans WHERE instrument_id = ?) AND NOT EXISTS (SELECT 1 FROM lending_services WHERE instrument_id = ?) AND NOT EXISTS (SELECT 1 FROM lending_photos WHERE instrument_id = ?)').bind(id, id, id, id).run();
		return !(await this.instrument(id));
	}

	async loans(): Promise<InstrumentLoan[]> {
		await this.ready();
		const { results } = await this.db.prepare(`SELECT * FROM lending_loans ${LATEST}`).all<LoanRow>();
		return results.map(toLoan);
	}

	async loansOf(email: string): Promise<InstrumentLoan[]> {
		await this.ready();
		const { results } = await this.db.prepare(`SELECT * FROM lending_loans WHERE email = ? ${LATEST}`).bind(email).all<LoanRow>();
		return results.map(toLoan);
	}

	async lend(loan: NewInstrumentLoan, now = new Date().toISOString()): Promise<InstrumentLoan | null> {
		await this.ready();
		const id = newId();
		const data: LoanData = { by: loan.by, ...(loan.handover ? { handover: loan.handover } : {}) };
		// One statement, so two people lending the same instrument at once can't both succeed.
		await this.db
			.prepare(
				`INSERT INTO lending_loans (id, instrument_id, email, name, from_day, due_day, data, created_at)
				SELECT ?, ?, ?, ?, ?, ?, ?, ?
				WHERE EXISTS (SELECT 1 FROM lending_instruments WHERE id = ? AND status = 'available')
				AND NOT EXISTS (SELECT 1 FROM lending_loans WHERE instrument_id = ? AND returned_day IS NULL)`
			)
			.bind(id, loan.instrumentId, loan.email, loan.name, loan.from, loan.due ?? null, JSON.stringify(data), now, loan.instrumentId, loan.instrumentId)
			.run();
		const row = await this.db.prepare('SELECT * FROM lending_loans WHERE id = ?').bind(id).first<LoanRow>();
		return row ? toLoan(row) : null;
	}

	async setDue(loanId: string, due: string | undefined): Promise<boolean> {
		await this.ready();
		const row = await this.db.prepare("UPDATE lending_loans SET due_day = ?, data = json_remove(data, '$.wish', '$.declined') WHERE id = ? AND returned_day IS NULL RETURNING id").bind(due ?? null, loanId).first<{ id: string }>();
		return !!row;
	}

	// One statement each, so a wish and its answer at the same moment can't overwrite each other.
	async setWish(loanId: string, email: string, wish: LoanWish): Promise<boolean> {
		await this.ready();
		const row = await this.db
			.prepare("UPDATE lending_loans SET data = json_set(json_remove(data, '$.declined'), '$.wish', json(?)) WHERE id = ? AND email = ? AND returned_day IS NULL RETURNING id")
			.bind(JSON.stringify(wish), loanId, email)
			.first<{ id: string }>();
		return !!row;
	}

	async declineWish(loanId: string, declined: { due: string; note?: string }): Promise<boolean> {
		await this.ready();
		const row = await this.db
			.prepare("UPDATE lending_loans SET data = json_set(json_remove(data, '$.wish'), '$.declined', json(?)) WHERE id = ? AND returned_day IS NULL AND json_extract(data, '$.wish.due') = ? RETURNING id")
			.bind(JSON.stringify(declined), loanId, declined.due)
			.first<{ id: string }>();
		return !!row;
	}

	async confirm(loanId: string, email: string, day: string): Promise<boolean> {
		await this.ready();
		const row = await this.db
			.prepare("UPDATE lending_loans SET data = json_set(data, '$.confirmed', COALESCE(json_extract(data, '$.confirmed'), ?)) WHERE id = ? AND email = ? AND returned_day IS NULL RETURNING id")
			.bind(day, loanId, email)
			.first<{ id: string }>();
		return !!row;
	}

	async services(instrumentId: string): Promise<ServiceEntry[]> {
		await this.ready();
		const { results } = await this.db
			.prepare('SELECT * FROM lending_services WHERE instrument_id = ? ORDER BY day DESC, created_at DESC')
			.bind(instrumentId)
			.all<{ id: string; instrument_id: string; day: string; data: string; created_at: string }>();
		return results.map((row) => ({ id: row.id, instrumentId: row.instrument_id, day: row.day, ...(JSON.parse(row.data) as ServiceData), createdAt: row.created_at }));
	}

	async addService(entry: NewServiceEntry, next?: string, now = new Date().toISOString()): Promise<ServiceEntry> {
		await this.ready();
		const id = newId();
		const statements = [
			this.db
				.prepare('INSERT INTO lending_services (id, instrument_id, day, data, created_at) VALUES (?, ?, ?, ?, ?)')
				.bind(id, entry.instrumentId, entry.day, JSON.stringify(serviceData(entry)), now)
		];
		if (next) statements.push(this.db.prepare("UPDATE lending_instruments SET data = json_set(data, '$.checkDue', ?) WHERE id = ?").bind(next, entry.instrumentId));
		else if (entry.kind === 'check') statements.push(this.db.prepare("UPDATE lending_instruments SET data = json_remove(data, '$.checkDue') WHERE id = ?").bind(entry.instrumentId));
		await this.db.batch(statements);
		return { ...entry, id, createdAt: now };
	}

	async removeService(id: string, instrumentId: string): Promise<void> {
		await this.ready();
		await this.db.prepare('DELETE FROM lending_services WHERE id = ? AND instrument_id = ?').bind(id, instrumentId).run();
	}

	async photos(instrumentId: string): Promise<InstrumentPhoto[]> {
		await this.ready();
		const { results } = await this.db.prepare('SELECT * FROM lending_photos WHERE instrument_id = ? ORDER BY day DESC, created_at DESC').bind(instrumentId).all<PhotoRow>();
		return results.map(toPhoto);
	}

	async photo(id: string): Promise<InstrumentPhoto | null> {
		await this.ready();
		const row = await this.db.prepare('SELECT * FROM lending_photos WHERE id = ?').bind(id).first<PhotoRow>();
		return row ? toPhoto(row) : null;
	}

	async addPhoto({ instrumentId, day, bytes, ...rest }: NewInstrumentPhoto, now = new Date().toISOString()): Promise<InstrumentPhoto> {
		await this.ready();
		const id = newId();
		const data: PhotoData = rest;
		await this.db.prepare('INSERT INTO lending_photos (id, instrument_id, day, bytes, data, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, instrumentId, day, bytes, JSON.stringify(data), now).run();
		return { id, instrumentId, day, bytes, ...data, createdAt: now };
	}

	async removePhoto(id: string): Promise<void> {
		await this.ready();
		await this.db.prepare('DELETE FROM lending_photos WHERE id = ?').bind(id).run();
	}

	async photoBytes(): Promise<number> {
		await this.ready();
		return (await this.db.prepare('SELECT COALESCE(SUM(bytes), 0) AS n FROM lending_photos').first<{ n: number }>())?.n ?? 0;
	}

	async giveBack(loanId: string, returned: string, returnNote?: string): Promise<boolean> {
		await this.ready();
		const row = await this.db.prepare('SELECT * FROM lending_loans WHERE id = ? AND returned_day IS NULL').bind(loanId).first<LoanRow>();
		if (!row) return false;
		const { wish: _, declined: __, ...kept } = JSON.parse(row.data) as LoanData;
		const data: LoanData = { ...kept, ...(returnNote ? { returnNote } : {}) };
		await this.db.prepare('UPDATE lending_loans SET returned_day = ?, data = ? WHERE id = ? AND returned_day IS NULL').bind(returned, JSON.stringify(data), loanId).run();
		return true;
	}

	async countBy(email: string): Promise<number> {
		await this.ready();
		const row = await this.db.prepare('SELECT COUNT(*) AS n FROM lending_loans WHERE email = ?').bind(email).first<{ n: number }>();
		return row?.n ?? 0;
	}

	async forget(email: string, stand: { email: string; name: string }): Promise<void> {
		await this.ready();
		await this.db.prepare("UPDATE lending_loans SET email = ?, name = ?, data = json_remove(data, '$.wish', '$.declined') WHERE email = ?").bind(stand.email, stand.name, email).run();
	}
}

export class MemoryLendingStore implements LendingStore {
	private kept = new Map<string, LendInstrument>();
	private lent: InstrumentLoan[] = [];
	private serviced: ServiceEntry[] = [];
	private pictures: InstrumentPhoto[] = [];

	private latest(loans: InstrumentLoan[]) {
		return loans.map((loan) => structuredClone(loan)).sort((a, b) => b.from.localeCompare(a.from) || b.createdAt.localeCompare(a.createdAt));
	}

	async instruments() {
		return [...this.kept.values()].map((instrument) => structuredClone(instrument)).sort((a, b) => a.kind.localeCompare(b.kind) || a.createdAt.localeCompare(b.createdAt));
	}

	async instrument(id: string) {
		const instrument = this.kept.get(id);
		return instrument ? structuredClone(instrument) : null;
	}

	async addInstrument(instrument: NewLendInstrument, now = new Date().toISOString()) {
		const added = { ...structuredClone(instrument), id: newId(), createdAt: now };
		this.kept.set(added.id, added);
		return structuredClone(added);
	}

	async updateInstrument(id: string, instrument: NewLendInstrument) {
		const old = this.kept.get(id);
		if (old) this.kept.set(id, { ...structuredClone(instrument), id, createdAt: old.createdAt });
	}

	async removeInstrument(id: string) {
		if (this.lent.some((loan) => loan.instrumentId === id) || this.serviced.some((entry) => entry.instrumentId === id) || this.pictures.some((photo) => photo.instrumentId === id)) return !this.kept.has(id);
		this.kept.delete(id);
		return true;
	}

	async loans() {
		return this.latest(this.lent);
	}

	async loansOf(email: string) {
		return this.latest(this.lent.filter((loan) => loan.email === email));
	}

	async lend(loan: NewInstrumentLoan, now = new Date().toISOString()) {
		if (this.kept.get(loan.instrumentId)?.status !== 'available') return null;
		if (this.lent.some((other) => other.instrumentId === loan.instrumentId && !other.returned)) return null;
		const { handover, due, ...rest } = loan;
		const added: InstrumentLoan = { ...rest, ...(due ? { due } : {}), ...(handover ? { handover } : {}), id: newId(), createdAt: now };
		this.lent.push(added);
		return structuredClone(added);
	}

	async setDue(loanId: string, due: string | undefined) {
		const loan = this.lent.find((one) => one.id === loanId && !one.returned);
		if (!loan) return false;
		if (due) loan.due = due;
		else delete loan.due;
		delete loan.wish;
		delete loan.declined;
		return true;
	}

	async setWish(loanId: string, email: string, wish: LoanWish) {
		const loan = this.lent.find((one) => one.id === loanId && one.email === email && !one.returned);
		if (!loan) return false;
		loan.wish = structuredClone(wish);
		delete loan.declined;
		return true;
	}

	async declineWish(loanId: string, declined: { due: string; note?: string }) {
		const loan = this.lent.find((one) => one.id === loanId && !one.returned && one.wish?.due === declined.due);
		if (!loan) return false;
		loan.declined = structuredClone(declined);
		delete loan.wish;
		return true;
	}

	async confirm(loanId: string, email: string, day: string) {
		const loan = this.lent.find((one) => one.id === loanId && one.email === email && !one.returned);
		if (loan) loan.confirmed ??= day;
		return !!loan;
	}

	async services(instrumentId: string) {
		return this.serviced
			.filter((entry) => entry.instrumentId === instrumentId)
			.map((entry) => structuredClone(entry))
			.sort((a, b) => b.day.localeCompare(a.day) || b.createdAt.localeCompare(a.createdAt));
	}

	async addService(entry: NewServiceEntry, next?: string, now = new Date().toISOString()) {
		const added = { ...structuredClone(entry), id: newId(), createdAt: now };
		this.serviced.push(added);
		const instrument = this.kept.get(entry.instrumentId);
		if (instrument && next) instrument.checkDue = next;
		else if (instrument && entry.kind === 'check') delete instrument.checkDue;
		return structuredClone(added);
	}

	async removeService(id: string, instrumentId: string) {
		this.serviced = this.serviced.filter((entry) => entry.id !== id || entry.instrumentId !== instrumentId);
	}

	async photos(instrumentId: string) {
		return this.pictures
			.filter((photo) => photo.instrumentId === instrumentId)
			.map((photo) => structuredClone(photo))
			.sort((a, b) => b.day.localeCompare(a.day) || b.createdAt.localeCompare(a.createdAt));
	}

	async photo(id: string) {
		return structuredClone(this.pictures.find((photo) => photo.id === id) ?? null);
	}

	async addPhoto(photo: NewInstrumentPhoto, now = new Date().toISOString()) {
		const added = { ...structuredClone(photo), id: newId(), createdAt: now };
		this.pictures.push(added);
		return structuredClone(added);
	}

	async removePhoto(id: string) {
		this.pictures = this.pictures.filter((photo) => photo.id !== id);
	}

	async photoBytes() {
		return this.pictures.reduce((sum, photo) => sum + photo.bytes, 0);
	}

	async giveBack(loanId: string, returned: string, returnNote?: string) {
		const loan = this.lent.find((one) => one.id === loanId && !one.returned);
		if (!loan) return false;
		Object.assign(loan, { returned, ...(returnNote ? { returnNote } : {}) });
		delete loan.wish;
		delete loan.declined;
		return true;
	}

	async countBy(email: string) {
		return this.lent.filter((loan) => loan.email === email).length;
	}

	async forget(email: string, stand: { email: string; name: string }) {
		for (const loan of this.lent) {
			if (loan.email !== email) continue;
			Object.assign(loan, stand);
			delete loan.wish;
			delete loan.declined;
		}
	}
}
