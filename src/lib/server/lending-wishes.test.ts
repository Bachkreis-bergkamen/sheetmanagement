import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formData } from '#lib/testing/form.ts';
import { MemoryLendingStore } from './lending-store.ts';

/** "Länger behalten" (#549): who may ask, what an answer changes, and what the borrower hears. */

let store = new MemoryLendingStore();
const deliver = vi.fn();
vi.mock('./lending.ts', () => ({ lendingStore: async () => store }));
vi.mock('./members.ts', () => ({ today: () => '2026-11-21' }));
vi.mock('./env.ts', () => ({ runInBackground: (work: Promise<unknown>) => void work }));
vi.mock('./jobs/deliver.ts', () => ({ channels: async () => ({}), deliver: (...args: unknown[]) => deliver(...args) }));
const { answerWish, askLonger } = await import('./lending-wishes.ts');

const as = (email: string) => ({ auth: 'on', access: { user: { email, name: email } } }) as unknown as App.Locals;
const post = (fields: Record<string, string>) => new Request('http://app/', { method: 'POST', body: formData(fields) });
const only = async () => (await store.loans())[0];
let loan: string;
let horn: string;

beforeEach(async () => {
	store = new MemoryLendingStore();
	deliver.mockReset().mockResolvedValue('push');
	horn = (await store.addInstrument({ kind: 'Horn', status: 'available' })).id;
	loan = (await store.lend({ instrumentId: horn, email: 'mia@example.org', name: 'Mia Beispiel', from: '2026-09-01', due: '2026-12-01', by: 'wart@example.org' }))!.id;
});

describe('asking', () => {
	it('keeps the wish on the borrower’s loan', async () => {
		expect(await askLonger(as('Mia@example.org'), post({ loan, due: '2027-07-15', wishNote: 'Konzert' }))).toEqual({ wishSaved: true });
		expect((await only()).wish).toMatchObject({ due: '2027-07-15', note: 'Konzert' });
	});

	it('refuses someone else’s loan, one that is back, and a date that is no extension', async () => {
		expect(await askLonger(as('paul@example.org'), post({ loan, due: '2027-07-15' }))).toMatchObject({ status: 409 });
		expect(await askLonger(as('mia@example.org'), post({ loan, due: '2026-11-30' }))).toMatchObject({ status: 400 });
		await store.giveBack(loan, '2026-11-20');
		expect(await askLonger(as('mia@example.org'), post({ loan, due: '2027-07-15' }))).toMatchObject({ status: 409 });
		expect(await only()).not.toHaveProperty('wish');
	});
});

describe('answering', () => {
	beforeEach(() => store.setWish(loan, 'mia@example.org', { due: '2027-07-15', at: '2026-11-20T10:00:00Z' }));

	it('agrees with one tap: the date moves and the borrower hears of it', async () => {
		expect(await answerWish(horn, post({ loan, due: '2027-07-15', answer: 'yes' }))).toHaveProperty('saved');
		expect(await only()).toMatchObject({ due: '2027-07-15' });
		await vi.waitFor(() => expect(deliver).toHaveBeenCalledOnce());
		expect(deliver.mock.calls[0]).toEqual(['mia@example.org', expect.objectContaining({ url: '/profil/leihinstrumente', title: expect.stringContaining('Horn') }), {}, { name: 'Mia Beispiel' }]);
	});

	it('declines with a sentence, and the old date stays', async () => {
		expect(await answerWish(horn, post({ loan, due: '2027-07-15', answer: 'no', declineNote: 'Schon versprochen.' }))).toHaveProperty('saved');
		expect(await only()).toMatchObject({ due: '2026-12-01', declined: { due: '2027-07-15', note: 'Schon versprochen.' } });
		await vi.waitFor(() => expect(deliver).toHaveBeenCalledOnce());
		expect(deliver.mock.calls[0][1].body).toContain('Schon versprochen.');
	});

	it('does not agree to a date the keeper never saw', async () => {
		await store.setWish(loan, 'mia@example.org', { due: '2029-01-01', at: '2026-11-21T10:00:00Z' });
		expect(await answerWish(horn, post({ loan, due: '2027-07-15', answer: 'yes' }))).toMatchObject({ status: 409 });
		expect(await only()).toMatchObject({ due: '2026-12-01', wish: { due: '2029-01-01' } });
		expect(deliver).not.toHaveBeenCalled();
	});
});
