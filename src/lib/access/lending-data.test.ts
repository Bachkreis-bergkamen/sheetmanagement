import { describe, expect, it } from 'vitest';
import { lendingData } from './my-data.ts';

describe('lendingData', () => {
	const instrument = { id: 'i1', kind: 'Horn', status: 'available' as const, createdAt: '2026-01-01T00:00:00Z' };
	const loan = { id: 'l1', instrumentId: 'i1', email: 'mia@example.org', name: 'Mia', from: '2026-09-01', due: '2026-12-01', by: 'wart@example.org', createdAt: '2026-09-01T00:00:00Z' };

	it('includes a wish to keep it longer and a refusal, only when there is one (#549)', () => {
		const row = (more: object) => lendingData([{ loan: { ...loan, ...more }, instrument }])['Leihinstrumente'][0];
		expect(row({})).not.toHaveProperty('Länger gewünscht bis');
		expect(row({ wish: { due: '2027-07-15', note: 'Konzert', at: '2026-11-20T10:00:00Z' } })).toMatchObject({ 'Länger gewünscht bis': '2027-07-15', Begründung: 'Konzert' });
		expect(row({ declined: { due: '2027-07-15', note: 'Schon versprochen' } })).toMatchObject({ 'Abgelehnt bis': '2027-07-15', Antwort: 'Schon versprochen' });
	});
});
