import { describe, expect, it } from 'vitest';
import type { Member } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { fitting, standIns } from './step-in.ts';

const member = (name: string, instrument: string, extra: Partial<Member> = {}) =>
	({ email: `${name.toLowerCase()}@example.org`, name, instrument, orchestras: ['EO'], status: 'aktiv', children: [], roles: [], groups: [], aliases: [], row: 2, linkVersion: 0, feedVersion: 0, ...extra }) as Member;
const answer = (name: string, given: 'yes' | 'maybe' | 'no') => ({ email: `${name.toLowerCase()}@example.org`, answer: given });
const options = { orchestra: 'EO', today: '2026-12-24', music: config, maySee: () => true };

describe('standIns', () => {
	it('lists maybes first, then who hasn’t answered, then other orchestras, by name', () => {
		const people = standIns([member('Zoe', 'Oboe'), member('Ada', 'Oboe'), member('Olaf', 'Oboe', { orchestras: ['A'] }), member('Mia', 'Oboe')], [answer('Mia', 'maybe')], options);
		expect(people.map(({ name, why }) => `${name} ${why}`)).toEqual(['Mia maybe', 'Ada open', 'Zoe open', 'Olaf other']);
		expect(people.at(-1)?.orchestras).toEqual(['A']);
	});

	it('leaves out who answered yes or no, who is away, and accounts that don’t play', () => {
		const members = [
			member('Ja', 'Oboe'),
			member('Nein', 'Oboe'),
			member('Pause', 'Oboe', { status: 'pausiert' }),
			member('Weg', 'Oboe', { status: 'inaktiv' }),
			member('Admin', 'Oboe', { status: 'verwaltung' }),
			member('Eltern', 'Oboe', { status: 'eltern' }),
			member('Ohne', '')
		];
		expect(standIns(members, [answer('Ja', 'yes'), answer('Nein', 'no')], options)).toEqual([]);
	});

	it('counts someone whose pause is over', () => {
		expect(standIns([member('Karl', 'Oboe', { status: 'pausiert', pausedUntil: '2026-12-23' })], [], options)).toHaveLength(1);
	});

	it('shows only members of the orchestras the viewer’s role covers', () => {
		const people = standIns([member('Ada', 'Oboe'), member('Olaf', 'Oboe', { orchestras: ['A'] })], [], { ...options, maySee: (each) => each.orchestras.includes('EO') });
		expect(people.map(({ name }) => name)).toEqual(['Ada']);
	});
});

describe('fitting', () => {
	const familyOf = (name: string) => config.instruments.find((instrument) => instrument.name === name)?.family;
	const people = standIns([member('Ada', 'Flöte, Oboe'), member('Flo', 'Flöte'), member('Tim', 'Trompete')], [], options);

	it('has those who play the instrument, also as their second, then its family', () => {
		const { same, family } = fitting(people, 'Oboe', familyOf);
		expect(same.map(({ name }) => name)).toEqual(['Ada']);
		expect(family.map(({ name }) => name)).toEqual(['Flo']);
	});
});
