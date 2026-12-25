import { expect, it } from 'vitest';
import { pairEnds, rankBuddies, type Player } from './buddies.ts';

const player = (name: string, instrument: string, numbers: number[], orchestras = ['EO']): Player => ({ email: `${name}@x.org`, name, choices: [{ instrument, numbers }], orchestras });
const names = (players: Player[]) => players.map((each) => each.name);

it('puts the same part of the same orchestra first', () => {
	const neu = player('Neu', 'Violine', [2]);
	const offers = [player('Flöte', 'Flöte', []), player('Fern', 'Violine', [2], ['A']), player('Erste', 'Violine', [1]), player('Pult', 'Violine', [2]), neu];
	expect(names(rankBuddies(neu, offers, []))).toEqual(['Pult', 'Erste', 'Flöte', 'Fern']);
});

it('spreads the new ones among those who fit alike', () => {
	const neu = player('Neu', 'Flöte', []);
	const offers = [player('Anna', 'Flöte', []), player('Bela', 'Flöte', [])];
	expect(names(rankBuddies(neu, offers, [{ newcomer: 'x@x.org', buddy: 'Anna@x.org', since: '' }]))).toEqual(['Bela', 'Anna']);
});

it('ends after 120 days', () => expect(pairEnds('2026-12-25T10:00:00.000Z')).toBe('2027-04-24'));
