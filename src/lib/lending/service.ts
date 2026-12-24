import { parseDay } from '#lib/access/access.ts';
import type { LendInstrument } from './lending.ts';

/**
 * What was done on an instrument the orchestra lends out (#296): repairs, and the regular care
 * (yearly check, rehairing a bow, new strings), with the workshop and what it cost. An entry can
 * say when the next check is due; the keepers are reminded then.
 */

export const SERVICE_KINDS = ['repair', 'check'] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

export interface ServiceEntry {
	id: string;
	instrumentId: string;
	kind: ServiceKind;
	/** "2027-01-15" */
	day: string;
	/** "Steg erneuert, neue Saiten" */
	what: string;
	workshop?: string;
	/** In cents, so sums stay exact. */
	cents?: number;
	/** Who entered it. */
	by: string;
	createdAt: string;
}

export type NewServiceEntry = Omit<ServiceEntry, 'id' | 'createdAt'>;

export type ServiceProblem = 'what-missing' | 'bad-date' | 'bad-cost' | 'next-not-later';

/** "45", "45,50", "1.234,50 €", "45.5" → cents; null when it isn't an amount. */
export function centsFrom(text: string): number | null {
	const plain = text.replace(/[\s€]/g, '');
	// A dot or comma before three digits separates thousands; before one or two it's the cents.
	const match = /^(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,](\d{1,2}))?$/.exec(plain);
	if (!match) return null;
	const cents = Number(match[1].replace(/[.,]/g, '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
	return cents <= 10_000_000 ? cents : null;
}

/** The form for one entry, and the day of the next check when it names one. */
export function serviceFromForm(data: FormData, today: string): { values: Omit<NewServiceEntry, 'instrumentId' | 'by'>; next?: string } | { problem: ServiceProblem } {
	const text = (name: string, max: number) => String(data.get(name) ?? '').trim().slice(0, max);
	const what = text('what', 500);
	if (!what) return { problem: 'what-missing' };
	const day = text('day', 20) ? parseDay(text('day', 20)) : today;
	const nextText = text('next', 20);
	const next = nextText ? parseDay(nextText) : undefined;
	if (!day || day > today || (nextText && !next)) return { problem: 'bad-date' };
	if (next && next <= day) return { problem: 'next-not-later' };
	const costText = text('cost', 20);
	const cents = costText ? centsFrom(costText) : undefined;
	if (cents === null) return { problem: 'bad-cost' };
	const workshop = text('workshop', 200);
	return {
		values: { kind: data.get('kind') === 'check' ? 'check' : 'repair', day, what, ...(workshop ? { workshop } : {}), ...(cents !== undefined ? { cents } : {}) },
		...(next ? { next } : {})
	};
}

export const totalCents = (entries: Pick<ServiceEntry, 'cents'>[]) => entries.reduce((sum, entry) => sum + (entry.cents ?? 0), 0);

/** From two weeks before the day on; an instrument out of use needs no check. */
export function checkIsDue(instrument: Pick<LendInstrument, 'status' | 'checkDue'>, today: string): boolean {
	if (!instrument.checkDue || instrument.status === 'retired') return false;
	return Date.parse(instrument.checkDue) - Date.parse(today) <= 14 * 86_400_000;
}
