import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { localD1 } from './db/local-d1.ts';
import { memoryStore } from './db/memory.ts';
import type { Library } from './library.ts';

let store = memoryStore();
let ready = true;
let works = true;
let site: string | null;
const sent: { to: string; subject: string; text: string; unsubscribe?: string }[] = [];
/** The Worker's bindings. */
const bindings = vi.hoisted(() => {
	const env: { DB?: unknown } = {};
	Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env } });
	return env;
});

vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./env.ts', () => ({ isDemo: () => false, orchestra: () => ({ name: 'Musterorchester' }) }));
vi.mock('./mail/index.ts', () => ({
	mailReady: async () => ready,
	sendMail: async (to: string, subject: string, text: string, { unsubscribe }: { unsubscribe?: string } = {}) => {
		if (works) sent.push({ to, subject, text, unsubscribe });
		return works;
	}
}));
vi.mock('./website-texts.ts', () => ({
	websiteUrl: async () => 'https://orchester.example',
	openWebsite: async () => site && { url: site, concerts: '/konzerte/' },
	concertOnWebsite: async (slug?: string) => (site && slug ? `${site}/konzerte/${slug}` : null)
}));

const event = (daysUntil: number) => ({ id: 'fest', type: 'konzert', displayTitle: 'Festkonzert', start: '2099-03-01T17:00:00+01:00', end: '2099-03-01T19:00:00+01:00', allDay: false, past: daysUntil < 0, daysUntil, location: 'Aula' }) as unknown as ShownEvent;
const concert = { id: 'fest', title: 'Festkonzert', dateKey: '2099-03-01', orchestras: ['EO'], partners: [], program: [{ title: 'Egmont', composer: 'Ludwig van Beethoven' }], event: event(14) };
const library = { today: '2099-02-15', concerts: [concert], concertsById: new Map([['fest', concert]]), piecesById: new Map() } as unknown as Library;
vi.mock('./library.ts', () => ({ getLibrary: async () => library, isPastConcert: () => false }));

const { audienceMail, audienceRequest, mailsDue, releaseMail, sendAudienceMails } = await import('./audience.ts');
const { setPublished, setPublicDetails } = await import('./public-concerts.ts');

beforeEach(async () => {
	store = memoryStore();
	bindings.DB = localD1();
	[ready, works, site] = [true, true, 'https://orchester.example'];
	sent.length = 0;
	await setPublished('fest', true);
});

const tokenIn = (text: string) => /[?&](?:ja|abmelden)=([\w-]+)/.exec(text)![1];
async function subscribe(email: string, lang = 'de') {
	await audienceRequest({ email, lang }, email);
	const token = tokenIn(sent.at(-1)!.text);
	await audienceRequest({ do: 'confirm', token }, email);
	sent.length = 0;
	return token;
}

describe('signing up for concert emails', () => {
	it('sends a link to confirm, in the language of the page', async () => {
		expect(await audienceRequest({ email: ' Anna@Example.org ', lang: 'en' }, '1')).toEqual({ ok: true });
		expect(sent).toMatchObject([{ to: 'anna@example.org', subject: 'Concert emails from Musterorchester: please confirm' }]);
		expect(sent[0].text).toContain('https://orchester.example/en/concert-emails?ja=');
	});

	it('doesn’t say who is on the list, and doesn’t write to them again', async () => {
		await subscribe('anna@example.org');
		expect(await audienceRequest({ email: 'anna@example.org' }, '2')).toEqual({ ok: true });
		expect(sent).toEqual([]);
	});

	it('refuses what is no address, too many tries and unknown links', async () => {
		expect(await audienceRequest({ email: 'anna' }, '1')).toMatchObject({ problem: 'email' });
		for (let i = 0; i < 2; i++) await audienceRequest({ email: 'anna@example.org' }, `${i}`);
		expect(await audienceRequest({ email: 'anna@example.org' }, '3')).toMatchObject({ status: 429, problem: 'rate' });
		expect(sent).toHaveLength(2);
		expect(await audienceRequest({ do: 'confirm', token: 'x' }, '1')).toMatchObject({ problem: 'gone' });
	});

	it('says so when no mail can go out', async () => {
		ready = false;
		expect(await audienceRequest({ email: 'anna@example.org' }, '1')).toMatchObject({ problem: 'unavailable' });
	});
});

describe('the mail about a concert', () => {
	it('is made from what the website shows, and goes out once', async () => {
		await setPublicDetails('fest', { text: { de: 'Ein Abend voller Musik.' }, ticketNote: { de: 'Eintritt frei', en: 'Free entry' } });
		await subscribe('anna@example.org');
		await subscribe('ben@example.org', 'en');
		expect(await mailsDue([concert])).toEqual(new Set(['fest']));
		expect(await releaseMail(event(14), library)).toEqual({ audienceReleased: true });
		expect(await releaseMail(event(14), library)).toMatchObject({ status: 409 });
		expect(await mailsDue([concert])).toEqual(new Set());

		expect(await sendAudienceMails()).toMatchObject({ ok: true });
		await sendAudienceMails();
		expect(sent.map(({ to }) => to)).toEqual(['anna@example.org', 'ben@example.org']);
		expect(sent[0].subject).toBe('Festkonzert am Sonntag, 1. März 2099');
		for (const part of ['17:00 Uhr', 'Aula', 'Ein Abend voller Musik.', 'Ludwig van Beethoven: Egmont', 'Eintritt: Eintritt frei', 'https://orchester.example/konzerte/festkonzert-2099']) expect(sent[0].text).toContain(part);
		expect(sent[1].text).toContain('Admission: Free entry');
		expect(sent[1].unsubscribe).toMatch(/^https:\/\/orchester\.example\/en\/concert-emails\?abmelden=/);
	});

	it('doesn’t reach someone who left, nor anyone once the concert is off the website', async () => {
		const anna = await subscribe('anna@example.org');
		await subscribe('ben@example.org');
		await releaseMail(event(14), library);
		await audienceRequest({ do: 'leave', token: anna }, '1');
		await setPublished('fest', false);
		await sendAudienceMails();
		expect(sent).toEqual([]);
		expect(await audienceMail(event(14), library)).toBeNull();
	});

	it('is tried three times, then given up', async () => {
		await subscribe('anna@example.org');
		await releaseMail(event(14), library);
		works = false;
		for (let i = 0; i < 3; i++) expect((await sendAudienceMails()).ok).toBe(false);
		expect((await sendAudienceMails()).ok).toBe(true);
	});

	it('waits until everyone can open the website, someone asked for it, and it is four weeks ahead', async () => {
		const state = async (days = 14) => (await audienceMail(event(days), library))?.state;
		expect(await state()).toBe('nobody');
		await subscribe('anna@example.org');
		expect(await state(29)).toBe('early');
		expect(await state()).toBe('ready');
		site = null;
		expect(await state()).toBe('closed');
		expect(await mailsDue([concert])).toEqual(new Set());
	});
});
