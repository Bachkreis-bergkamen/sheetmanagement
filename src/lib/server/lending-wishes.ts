import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { formatDay } from '#lib/events/format.ts';
import * as t from '#lib/i18n/texts.ts';
import { declineNoteFromForm, instrumentName, openLoanOf, wishFromForm, type InstrumentLoan } from '#lib/lending/lending.ts';
import { runInBackground } from './env.ts';
import { channels, deliver } from './jobs/deliver.ts';
import { lendingStore } from './lending.ts';
import { today } from './members.ts';

/**
 * "Länger behalten" (#549): the borrower asks on /profil for a later return date, and whoever
 * looks after the instruments agrees or declines on the instrument's page. The borrower hears
 * of the answer the way they get reminders.
 */

const day = (value: string) => formatDay(value, config.locale);

/** The borrower's wish, for their own open loan only. */
export async function askLonger(locals: App.Locals, request: Request) {
	const email = normalizeEmail(locals.access.user?.email ?? '');
	const store = await lendingStore();
	if (!store || !email) return fail(404, { wishMessage: t.lending.gone });
	const data = await request.formData();
	try {
		const loan = (await store.loansOf(email)).find((one) => one.id === String(data.get('loan') ?? '') && !one.returned);
		if (!loan) return fail(409, { wishMessage: t.lending.loanGone });
		const checked = wishFromForm(data, loan, today());
		if ('problem' in checked) return fail(400, { wishMessage: t.lending.wish.problems[checked.problem] });
		if (!(await store.setWish(loan.id, email, { ...checked.values, at: new Date().toISOString() }))) return fail(409, { wishMessage: t.lending.loanGone });
	} catch (cause) {
		console.error('Asking to keep an instrument longer failed:', cause);
		return fail(503, { wishMessage: t.lending.failed });
	}
	return { wishSaved: true };
}

/** The borrower confirms that they have the instrument in the state noted at the handover (#296). */
export async function confirmReceipt(locals: App.Locals, request: Request) {
	const email = normalizeEmail(locals.access.user?.email ?? '');
	const store = await lendingStore();
	if (!store || !email) return fail(404, { wishMessage: t.lending.gone });
	const id = String((await request.formData()).get('loan') ?? '');
	try {
		if (!(await store.confirm(id, email, today()))) return fail(409, { wishMessage: t.lending.loanGone });
	} catch (cause) {
		console.error('Confirming a lent instrument failed:', cause);
		return fail(503, { wishMessage: t.lending.failed });
	}
	return { loanConfirmed: true };
}

/** The keeper's answer to the wish they saw: "yes" sets its date, anything else declines it. */
export async function answerWish(instrumentId: string, request: Request) {
	const store = await lendingStore();
	if (!store) return fail(503, { message: t.lending.notSetUp });
	const data = await request.formData();
	const agreed = data.get('answer') === 'yes';
	try {
		const loan = openLoanOf(await store.loans(), instrumentId);
		// Asked for another date meanwhile, answered by someone else, or already back.
		if (!loan?.wish || loan.id !== String(data.get('loan') ?? '') || loan.wish.due !== String(data.get('due') ?? '')) return fail(409, { message: t.lending.wish.changed });
		const { due } = loan.wish;
		const note = agreed ? undefined : declineNoteFromForm(data);
		const done = agreed ? await store.setDue(loan.id, due) : await store.declineWish(loan.id, { due, ...(note ? { note } : {}) });
		if (!done) return fail(409, { message: t.lending.wish.changed });
		await tellBorrower(loan, agreed ? { due } : { declined: due, note });
		return { saved: agreed ? t.lending.wish.agreed(day(due)) : t.lending.wish.declined };
	} catch (cause) {
		console.error('Answering a wish to keep an instrument longer failed:', cause);
		return fail(503, { message: t.lending.failed });
	}
}

/** Tells the borrower the answer after the response; without devices or mail they see it on /profil. */
export async function tellBorrower(loan: InstrumentLoan, answer: { due: string | undefined } | { declined: string; note?: string }) {
	const instrument = await (await lendingStore())?.instrument(loan.instrumentId);
	if (!instrument) return;
	const name = instrumentName(instrument);
	const w = t.lending.wish.notice;
	const notice =
		'declined' in answer
			? { title: w.declinedTitle(name), body: w.declinedBody(day(answer.declined), loan.due ? day(loan.due) : undefined, answer.note) }
			: { title: w.agreedTitle(name), body: answer.due ? w.agreedBody(day(answer.due)) : w.openBody };
	runInBackground(
		channels()
			.then((ways) => deliver(loan.email, { ...notice, url: '/profil/leihinstrumente', tag: `instrument-${loan.id}` }, ways, { name: loan.name }))
			.catch((cause) => console.error('Telling a borrower about their wish failed:', cause))
	);
}
