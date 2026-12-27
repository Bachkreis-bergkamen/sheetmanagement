import type { D1, D1Statement } from './sql.ts';

/** A new row's id, short enough for an address. */
export const rowId = (length = 12) => crypto.randomUUID().replace(/-/g, '').slice(0, length);

/**
 * Makes a store's tables on first use, so a new D1 database needs no setup step. All of them go
 * in one batch: one round trip on a new instance's first request instead of one per statement.
 * Asking again waits for the same batch; after a failure the next call tries again.
 */
export function tablesOnce(db: D1, schema: string[], then?: () => Promise<void>): () => Promise<void> {
	let ready: Promise<void> | undefined;
	return () =>
		(ready ??= db
			.batch(schema.map((statement) => db.prepare(statement)))
			.then(() => then?.())
			.catch((cause: unknown) => {
				ready = undefined;
				throw cause;
			}));
}

/**
 * What the features' D1 stores share: plain SQL with its values, always after the tables are
 * there. A subclass passes its SCHEMA on and never has to think of either again.
 */
export abstract class SqlTables {
	private readonly ready: () => Promise<void>;

	/** `then` runs once after the tables are made; it has to use `db` itself, the methods below wait for it. */
	constructor(
		/** For the statements of a batch(); everything else goes through the methods below. */
		protected readonly db: D1,
		schema: string[],
		then?: () => Promise<void>
	) {
		this.ready = tablesOnce(db, schema, then);
	}

	protected async rows<T = Record<string, unknown>>(sql: string, ...values: unknown[]): Promise<T[]> {
		await this.ready();
		return (await this.db.prepare(sql).bind(...values).all<T>()).results;
	}

	/** The first row, or null. */
	protected async row<T = Record<string, unknown>>(sql: string, ...values: unknown[]): Promise<T | null> {
		await this.ready();
		return this.db.prepare(sql).bind(...values).first<T>();
	}

	protected async run(sql: string, ...values: unknown[]): Promise<void> {
		await this.ready();
		await this.db.prepare(sql).bind(...values).run();
	}

	/** Statements that belong together (#351): all of them or none. */
	protected async batch(statements: D1Statement[]): Promise<unknown[]> {
		await this.ready();
		return this.db.batch(statements);
	}
}
