import { describe, expect, it } from 'vitest';
import { config } from '#lib/config/index.ts';
import { formData } from '#lib/testing/form.ts';
import { asks, asksGroups, canSeePoll, mayPropose, ownSections, sectionalFromForm, type Asked } from './audience.ts';

const day = '2027-01-10';
const player = (instrument: string, more: Partial<Asked> = {}): Asked => ({ groups: [], orchestras: ['EO'], status: 'aktiv', instrument, ...more });
const forSection = (section: string, orchestra = 'EO') => ({ groups: [], sectional: { section, orchestra } });
const asked = (section: string, member: Asked) => asks(forSection(section), member, day, config);

describe('who a poll is for', () => {
	it('asks its groups, not everyone who sees it', () => {
		const poll = { groups: ['Orga'], createdBy: 'vera@example.org' };
		expect(asksGroups(poll, ['orga '])).toBe(true);
		expect(asksGroups(poll, ['Geigen'])).toBe(false);
		expect(asks(poll, player('Geige', { groups: ['Orga'] }), day, config)).toBe(true);
		expect(asks(poll, undefined, day, config)).toBe(false);
		expect(canSeePoll(poll, { email: 'vera@example.org', plans: false }, false)).toBe(true);
		expect(canSeePoll(poll, { email: 'ada@example.org', plans: true }, false)).toBe(true);
		expect(canSeePoll(poll, { email: 'ben@example.org', plans: false }, true)).toBe(true);
		expect(canSeePoll(poll, { email: 'ben@example.org', plans: false }, false)).toBe(false);
	});

	it('asks for a sectional only that section of that orchestra (#622)', () => {
		expect(asked('Geige II', player('Geige II'))).toBe(true);
		expect(asked('Geige II', player('Geige I & II, Viola'))).toBe(true);
		expect(asked('Geige II', player('Geige'))).toBe(true);
		expect(asked('Geige II', player('Geige I'))).toBe(false);
		expect(asked('Geige', player('Geige I'))).toBe(true);
		expect(asked('Geige II', player('Flöte II'))).toBe(false);
		expect(asked('Geige II', player('Geige II', { orchestras: ['A'] }))).toBe(false);
		expect(asked('Geige II', player('Geige II', { groups: ['Orga'], status: 'inaktiv' }))).toBe(false);
	});

	it('leaves out whoever is on a break, until it is over', () => {
		expect(asked('Geige', player('Geige', { status: 'pausiert', pausedUntil: '2027-02-01' }))).toBe(false);
		expect(asked('Geige', player('Geige', { status: 'pausiert', pausedUntil: '2027-01-09' }))).toBe(true);
	});
});

describe('proposing a sectional', () => {
	it('is for whoever plays now', () => {
		expect(mayPropose(player('Geige'), day)).toBe(true);
		for (const status of ['inaktiv', 'verwaltung', 'eltern', 'pausiert'] as const) expect(mayPropose(player('Geige', { status }), day)).toBe(false);
		expect(mayPropose(undefined, day)).toBe(false);
	});

	it('offers the own part and the whole instrument', () => {
		expect(ownSections(player('Geige II'), config)).toEqual(['Geige II', 'Geige']);
		expect(ownSections(player('Flöte, Geige I'), config)).toEqual(['Flöte', 'Geige I', 'Geige']);
		expect(ownSections(player(''), config)).toEqual([]);
	});

	it('takes only what the member plays', () => {
		const sections = ['Geige II', 'Geige'];
		expect(sectionalFromForm(formData({ section: 'Geige', orchestra: 'EO', place: ' Aula ' }), sections, ['EO', 'A'])).toEqual({ section: 'Geige', orchestra: 'EO', place: 'Aula' });
		expect(sectionalFromForm(formData({ section: 'Geige' }), sections, ['EO'])).toEqual({ section: 'Geige', orchestra: 'EO', place: undefined });
		expect(sectionalFromForm(formData({ section: 'Flöte', orchestra: 'EO' }), sections, ['EO'])).toBeNull();
		expect(sectionalFromForm(formData({ section: 'Geige', orchestra: 'B' }), sections, ['EO', 'A'])).toBeNull();
		expect(sectionalFromForm(formData({ section: 'Geige' }), sections, ['EO', 'A'])).toBeNull();
	});
});
