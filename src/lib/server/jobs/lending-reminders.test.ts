import { expect, it, vi } from 'vitest';
import { buildAccessList } from '#lib/access/access.ts';
import { MemoryLendingStore } from '../lending-store.ts';

const store = new MemoryLendingStore();
vi.mock('../lending.ts', async (actual) => ({ ...(await actual<typeof import('../lending.ts')>()), lendingStore: async () => store }));
const { lendingReminders } = await import('./lending-reminders.ts');

const access = buildAccessList({
	members: [
		['E-Mail', 'Name', 'Instrument', 'Gruppen', 'Status'],
		['mia@example.org', 'Mia', 'Geige', '', 'aktiv'],
		['wart@example.org', 'Wanda Wart', 'Cello', 'Instrumentenwart', 'aktiv'],
		['alt@example.org', 'Alt', 'Geige', '', 'inaktiv']
	],
	groups: [['Gruppe', 'Beschreibung'], ['Instrumentenwart', '']],
	rights: [['Wer', 'Recht'], ['Instrumentenwart', 'instrumente.verwalten']]
});

it('reminds the borrower and those who look after the instruments, when due soon and when overdue (#296)', async () => {
	const lend = async (kind: string, email: string, name: string, due?: string) => {
		const instrument = await store.addInstrument({ kind, status: 'available' });
		return (await store.lend({ instrumentId: instrument.id, email, name, from: '2026-01-10', due, by: 'wart@example.org' }))!;
	};
	const violin = await lend('Violine 3/4', 'mia@example.org', 'Mia', '2026-11-25');
	await lend('Viola', 'alt@example.org', 'Alt', '2026-11-10');
	await lend('Horn', 'mia@example.org', 'Mia', '2027-07-15');
	await lend('Oboe', 'mia@example.org', 'Mia');
	const back = await lend('Tuba', 'mia@example.org', 'Mia', '2026-11-01');
	await store.giveBack(back.id, '2026-11-02');

	const due = await lendingReminders('2026-11-21', access, [], (day) => day);
	const short = due.map((one) => [one.kind, one.recipient, one.notice.title]).sort((a, b) => a[2].localeCompare(b[2]) || a[1].localeCompare(b[1]));
	expect(short).toEqual([
		// Alt has left the orchestra: only the keeper hears of it.
		['instrument-overdue', 'wart@example.org', 'Viola ist überfällig'],
		['instrument-due', 'mia@example.org', 'Violine 3/4 bald zurückgeben'],
		['instrument-due', 'wart@example.org', 'Violine 3/4 bald zurückgeben']
	]);
	expect(due.find((one) => one.recipient === 'mia@example.org')).toMatchObject({ subject: `${violin.id}|2026-11-25`, notice: { url: '/profil/leihinstrumente' } });
	expect(due.find((one) => one.about === due[0].about && one.recipient === 'wart@example.org')?.notice.body).toContain('Verliehen an');
});

it('tells only those who look after the instruments that a check is due, once per date', async () => {
	const flute = await store.addInstrument({ kind: 'Querflöte', status: 'available', checkDue: '2025-02-10' });
	await store.addInstrument({ kind: 'Fagott', status: 'retired', checkDue: '2025-02-10' });
	const checks = (await lendingReminders('2025-02-01', access, [], (day) => day)).filter((one) => one.kind === 'instrument-check');
	expect(checks.map((one) => [one.recipient, one.subject, one.notice.title])).toEqual([['wart@example.org', `${flute.id}|2025-02-10`, 'Querflöte: Durchsicht fällig']]);
	expect((await lendingReminders('2025-01-20', access, [], (day) => day)).some((one) => one.kind === 'instrument-check')).toBe(false);
});
