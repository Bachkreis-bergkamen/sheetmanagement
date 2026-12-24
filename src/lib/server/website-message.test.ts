import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from './db/memory.ts';
import { MemoryNewcomerStore } from './newcomers-store.ts';
import type { Store } from './db/types.ts';

let store: Store;
let env: Record<string, string>;
let works = true;
let account: { email: string } | null;
const sent: { to: string; subject: string; text: string; replyTo?: string; attachment?: object }[] = [];

vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./env.ts', () => ({ appEnv: () => env }));
let newcomers = new MemoryNewcomerStore();
vi.mock('./newcomers.ts', () => ({ newcomerStore: async () => newcomers }));
vi.mock('./mail/index.ts', () => ({
	mailAccount: async () => account,
	sendMail: async (to: string, subject: string, text: string, { replyTo, attachment }: { replyTo?: string; attachment?: object } = {}) => {
		if (works) sent.push({ to, subject, text, replyTo, attachment });
		return works;
	}
}));

const { sendWebsiteMessage } = await import('./website-message.ts');
const message = { name: 'Erika Muster', email: 'Erika@example.org', subject: 'Austausch', message: 'Hallo!' };

beforeEach(() => {
	store = memoryStore();
	env = {};
	works = true;
	account = { email: 'orchester@example.org' };
	sent.length = 0;
	newcomers = new MemoryNewcomerStore();
});

describe('messages from the website', () => {
	it('go to the orchestra, and answers to the visitor', async () => {
		expect(await sendWebsiteMessage({ ...message, to: 'fremd@example.org' }, '1.1.1.1')).toEqual({ ok: true });
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({ to: 'orchester@example.org', subject: '[Website] Austausch', replyTo: 'erika@example.org' });
		expect(sent[0].text).toContain('Hallo!');
	});

	it('put who asks to play along on the list, without the message, and only from the website itself (#621)', async () => {
		const playing = { instrument: 'Fagott', orchestra: 'nirgends' };
		await sendWebsiteMessage({ ...message, playing }, '1.1.1.1');
		await sendWebsiteMessage(message, '1.1.1.1', true);
		expect(await newcomers.list()).toEqual([]);
		await sendWebsiteMessage({ ...message, playing }, '1.1.1.1', true);
		expect(await newcomers.list()).toEqual([{ email: 'erika@example.org', name: 'Erika Muster', instrument: 'Fagott', orchestra: '', askedAt: expect.any(String), answeredAt: null }]);
		expect(sent).toHaveLength(3);
		// The email fails: the request still waits in the app.
		works = false;
		expect(await sendWebsiteMessage({ ...message, playing }, '1.1.1.1', true)).toEqual({ ok: true });
	});

	it('go to the set addresses, membership applications to the club', async () => {
		env = { LEGAL_EMAIL: 'legal@example.org', MEMBERSHIP_EMAIL: 'verein@example.org' };
		await sendWebsiteMessage({ ...message, topic: 'mitgliedschaft' }, '1.1.1.1');
		await sendWebsiteMessage({ ...message, topic: 'sonstwas' }, '1.1.1.1');
		env.CONTACT_EMAIL = 'kontakt@example.org';
		await sendWebsiteMessage(message, '1.1.1.1');
		expect(sent.map(({ to }) => to)).toEqual(['verein@example.org', 'legal@example.org', 'kontakt@example.org']);
	});

	it('need a name, an address and a text of sensible length', async () => {
		const problem = async (change: object) => (await sendWebsiteMessage({ ...message, ...change }, '1.1.1.1')) as object;
		expect(await problem({ name: '' })).toMatchObject({ status: 400, problem: 'name' });
		expect(await problem({ email: 'a@b.org, c@d.org' })).toMatchObject({ status: 400, problem: 'email' });
		expect(await problem({ message: ' ' })).toMatchObject({ status: 400, problem: 'message' });
		expect(await problem({ message: 'x'.repeat(5001) })).toMatchObject({ status: 400, problem: 'message' });
		expect(await problem({ subject: ['x'] })).toMatchObject({ status: 400, problem: 'message' });
		expect(sent).toEqual([]);
	});

	it('bring a membership’s PDF only when locked, and only from the website itself', async () => {
		const pdf = btoa('%PDF-2.0 … trailer << /Encrypt 5 0 R >>'.replace('…', '.'));
		const membership = { ...message, topic: 'mitgliedschaft', pdf };
		expect(await sendWebsiteMessage(membership, '1.1.1.1', true)).toEqual({ ok: true });
		expect(sent[0].attachment).toEqual({ name: 'beitrittserklaerung.pdf', type: 'application/pdf', base64: pdf });
		const file = { status: 400, problem: 'file' };
		expect(await sendWebsiteMessage(membership, '1.1.1.1')).toMatchObject(file);
		expect(await sendWebsiteMessage({ ...membership, topic: 'kontakt' }, '1.1.1.1', true)).toMatchObject(file);
		expect(await sendWebsiteMessage({ ...membership, pdf: btoa('%PDF-1.7 offen') }, '1.1.1.1', true)).toMatchObject(file);
		expect(sent).toHaveLength(1);
	});

	it('are limited per caller and per sender', async () => {
		for (let i = 0; i < 6; i++) expect(await sendWebsiteMessage({ ...message, email: `a${i}@example.org` }, '1.1.1.1')).toEqual({ ok: true });
		expect(await sendWebsiteMessage({ ...message, email: 'neu@example.org' }, '1.1.1.1')).toMatchObject({ status: 429, problem: 'rate' });
		expect(await sendWebsiteMessage({ ...message, email: 'neu@example.org' }, '2.2.2.2')).toEqual({ ok: true });
	});

	it('say so when they could not be sent, also in the error log, without their content (#632)', async () => {
		works = false;
		expect(await sendWebsiteMessage(message, '1.1.1.1')).toMatchObject({ status: 503, problem: 'unavailable' });
		const log = await store.errorLog(1);
		expect(log).toMatchObject([{ place: 'Website', message: expect.stringContaining('Nachricht von der Website') }]);
		expect(JSON.stringify(log)).not.toContain(message.message);
		account = null;
		expect(await sendWebsiteMessage(message, '1.1.1.1')).toMatchObject({ status: 503, problem: 'unavailable' });
	});
});
