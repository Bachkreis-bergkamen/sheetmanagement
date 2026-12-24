import type { AccessList } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { instrumentName, loanUrgency, urgentInstrumentLoans } from '#lib/lending/lending.ts';
import { checkIsDue } from '#lib/lending/service.ts';
import { peopleWithRight, type Reminder } from '#lib/reminders/reminders.ts';
import { LENDING_RIGHT, lendingStore } from '../lending.ts';
import type { Notice } from '../push/index.ts';

/**
 * Reminders for lent instruments (#296), sent by the reminders job with the others: once when
 * one is due within two weeks and once when it's overdue, to whoever has it and to those who
 * look after the instruments. A new return date reminds again. Those also hear once when an
 * instrument's next check is due (service.ts).
 */
export async function lendingReminders(
	today: string,
	access: AccessList | null,
	bootstrapAdmins: string[],
	formatDay: (day: string) => string
): Promise<(Reminder<unknown> & { notice: Notice })[]> {
	const store = await lendingStore();
	if (!store) return [];
	const [loans, instruments] = await Promise.all([store.loans(), store.instruments()]);
	const byId = new Map(instruments.map((instrument) => [instrument.id, instrument]));
	const keepers = peopleWithRight(access, bootstrapAdmins, LENDING_RIGHT);
	// The loan keeps the address it was made with; someone who has left gets no more messages.
	const members = new Set((access?.members ?? []).filter((member) => member.status !== 'inaktiv').map((member) => member.email));

	const checks = instruments
		.filter((instrument) => checkIsDue(instrument, today))
		.flatMap((instrument) =>
			keepers.map((recipient) => ({
				kind: 'instrument-check' as const,
				subject: `${instrument.id}|${instrument.checkDue}`,
				about: instrument,
				recipient,
				notice: {
					title: t.reminders.instrumentCheckTitle(instrumentName(instrument)),
					body: t.reminders.instrumentCheckBody(formatDay(instrument.checkDue!)),
					url: `/leihinstrumente/${encodeURIComponent(instrument.id)}`,
					tag: `instrument-check-${instrument.id}`
				}
			}))
		);

	const due = urgentInstrumentLoans(loans, today).flatMap((loan) => {
		const instrument = byId.get(loan.instrumentId);
		if (!instrument || !loan.due) return [];
		const overdue = loanUrgency(loan, today) === 'overdue';
		const name = instrumentName(instrument);
		const due = formatDay(loan.due);
		const about = { kind: overdue ? ('instrument-overdue' as const) : ('instrument-due' as const), subject: `${loan.id}|${loan.due}`, about: loan };
		const title = overdue ? t.reminders.instrumentOverdueTitle(name) : t.reminders.instrumentDueTitle(name);
		const tag = `instrument-${loan.id}`;
		const own = members.has(loan.email) ? [{ ...about, recipient: loan.email, notice: { title, body: t.reminders.instrumentOwnBody(due), url: '/profil#leihinstrumente', tag } }] : [];
		return [
			...own,
			...keepers
				.filter((email) => email !== loan.email)
				.map((recipient) => ({
					...about,
					recipient,
					notice: { title, body: t.reminders.instrumentKeeperBody(loan.name, due), url: `/leihinstrumente/${encodeURIComponent(instrument.id)}`, tag }
				}))
		];
	});
	return [...due, ...checks];
}
